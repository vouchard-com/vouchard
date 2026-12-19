"""AST-based SQL hasher using sqlglot with separate description/meta hashes."""

from __future__ import annotations

import hashlib
import json
import re

import sqlglot
from sqlglot import exp

from .types import NumericToken, SqlHashes

_REF_PAT = re.compile(r"\{\{\s*ref\(\s*['\"]([^'\"]+)['\"]\s*\)\s*\}\}")
_SRC_PAT = re.compile(r"\{\{\s*source\(\s*['\"]([^'\"]+)['\"]\s*,\s*['\"]([^'\"]+)['\"]\s*\)\s*\}\}")

_OP_MAP = {
    "lt": "<",
    "lte": "<=",
    "gt": ">",
    "gte": ">=",
    "eq": "=",
    "neq": "!=",
    "<": "<",
    "<=": "<=",
    ">": ">",
    ">=": ">=",
    "=": "=",
    "!=": "!=",
    "<>": "!=",
}


def _sha(s: str) -> str:
    return hashlib.sha256(s.encode("utf-8")).hexdigest()


def _strip_jinja(sql: str) -> str:
    sql = _REF_PAT.sub(lambda m: f"__ref_{m.group(1)}__", sql)
    sql = _SRC_PAT.sub(lambda m: f"__source_{m.group(1)}_{m.group(2)}__", sql)
    return sql


def hash_sql(
    sql: str,
    dialect: str = "postgres",
    description: str | None = None,
    meta: dict | None = None,
    tags: list[str] | None = None,
) -> SqlHashes:
    """Hash SQL semantics, schema, logic, description, meta, and dependencies."""
    stripped = _strip_jinja(sql or "")
    deps = sorted(
        set(_REF_PAT.findall(sql or ""))
        | {f"{a}.{b}" for a, b in _SRC_PAT.findall(sql or "")}
    )
    dep_hash = _sha(json.dumps(deps, sort_keys=True))
    desc_norm = " ".join((description or "").split()).strip()
    desc_hash = _sha(desc_norm)
    meta_hash = _sha(
        json.dumps({"meta": meta or {}, "tags": sorted(tags or [])}, sort_keys=True)
    )

    if not stripped.strip():
        return SqlHashes(
            canonical_hash=_sha(""),
            schema_hash=_sha("[]"),
            logic_hash=_sha(""),
            description_hash=desc_hash,
            meta_hash=meta_hash,
            dep_hash=dep_hash,
            numeric_tokens=[],
            columns=[],
            definition_text=description,
            parse_failed=False,
        )

    try:
        tree = sqlglot.parse_one(stripped, read=dialect)
    except Exception:
        return SqlHashes(
            canonical_hash=_sha(stripped),
            schema_hash=_sha(""),
            logic_hash=_sha(""),
            description_hash=desc_hash,
            meta_hash=meta_hash,
            dep_hash=dep_hash,
            numeric_tokens=[],
            columns=[],
            definition_text=description,
            parse_failed=True,
        )

    canon = _canonicalize(tree)
    columns = sorted(_extract_columns(canon))
    logic = _extract_logic(canon)
    numeric = _extract_numeric(tree)

    return SqlHashes(
        canonical_hash=_sha(canon.sql(dialect=dialect, pretty=False)),
        schema_hash=_sha(json.dumps(columns)),
        logic_hash=_sha(logic.sql(dialect=dialect, pretty=False)),
        description_hash=desc_hash,
        meta_hash=meta_hash,
        dep_hash=dep_hash,
        numeric_tokens=numeric,
        columns=columns,
        definition_text=description,
        parse_failed=False,
    )


def _canonicalize(tree: exp.Expression) -> exp.Expression:
    def _norm(node: exp.Expression) -> exp.Expression:
        if isinstance(node, exp.Identifier):
            node.set("this", node.name.lower())
        if isinstance(node, exp.Literal) and node.is_number:
            try:
                node.set("this", str(float(node.this)))
            except Exception:
                pass
        return node

    return tree.copy().transform(_norm)


def _extract_columns(tree: exp.Expression) -> set[str]:
    return {c.name.lower() for c in tree.find_all(exp.Column) if c.name}


def _extract_logic(tree: exp.Expression) -> exp.Expression:
    clauses: list[exp.Expression] = []
    for cls in (exp.Where, exp.Join, exp.Group, exp.Having, exp.Order):
        clauses.extend(tree.find_all(cls))
    agg = list(tree.find_all(exp.AggFunc))
    return exp.Tuple(expressions=clauses + agg)


def _extract_numeric(tree: exp.Expression) -> list[NumericToken]:
    out: list[NumericToken] = []
    for node in tree.find_all(exp.Binary):
        op = _OP_MAP.get(node.key)
        if not op:
            continue
        left, right = node.left, node.right
        num, col = None, None
        if isinstance(right, exp.Literal) and right.is_number:
            try:
                num = float(right.this)
                col = left if isinstance(left, exp.Column) else None
            except Exception:
                num = None
        elif isinstance(left, exp.Literal) and left.is_number:
            try:
                num = float(left.this)
                col = right if isinstance(right, exp.Column) else None
            except Exception:
                num = None
        if num is None:
            continue
        clause = "having" if node.find_ancestor(exp.Having) else "where"
        out.append(
            NumericToken(
                column=col.name.lower() if col and col.name else "?",
                operator=op,
                value=num,
                clause=clause,
            )
        )
    return out
