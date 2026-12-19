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


def _lit_number(node: exp.Expression | None) -> float | None:
    if isinstance(node, exp.Literal) and node.is_number:
        try:
            return float(node.this)
        except Exception:
            return None
    if isinstance(node, exp.Neg) and isinstance(node.this, exp.Literal) and node.this.is_number:
        try:
            return -float(node.this.this)
        except Exception:
            return None
    return None


def _expr_label(node: exp.Expression) -> str:
    if isinstance(node, exp.Column) and node.name:
        return node.name.lower()
    sql_lower = node.sql().lower()
    if "datediff" in sql_lower or "date_diff" in sql_lower:
        return "datediff_day"
    cols = [c.name.lower() for c in node.find_all(exp.Column) if c.name]
    return cols[0] if cols else "?"


def _extract_numeric(tree: exp.Expression) -> list[NumericToken]:
    out: list[NumericToken] = []
    for node in tree.find_all(exp.Binary):
        op = _OP_MAP.get(node.key)
        if not op:
            continue
        left, right = node.left, node.right
        num = _lit_number(right)
        expr_side = left if num is not None else None
        if num is None:
            num = _lit_number(left)
            expr_side = right if num is not None else None
        if num is None or expr_side is None:
            continue
        clause = "having" if node.find_ancestor(exp.Having) else "where"
        out.append(
            NumericToken(
                column=_expr_label(expr_side),
                operator=op,
                value=num,
                clause=clause,
            )
        )

    # Extract dateadd / date_add / date_sub / interval day offsets (e.g. dateadd(day, -30, ...))
    for fn in tree.find_all((exp.DateAdd, exp.DateSub, exp.Anonymous, exp.Interval)):
        sql_lower = fn.sql().lower()
        if isinstance(fn, exp.Anonymous) and fn.name.lower() not in ("dateadd", "date_add", "date_sub", "datediff", "date_diff"):
            continue
        if "day" not in sql_lower and "week" not in sql_lower and "month" not in sql_lower:
            continue
        unit_mult = 30.0 if "month" in sql_lower else (7.0 if "week" in sql_lower else 1.0)
        for arg in fn.find_all((exp.Literal, exp.Neg)):
            if isinstance(arg, exp.Neg) or (isinstance(arg, exp.Literal) and not isinstance(arg.parent, exp.Neg)):
                val = _lit_number(arg)
                if val is not None and abs(val) > 0:
                    out.append(
                        NumericToken(
                            column="dateadd_day",
                            operator="=",
                            value=abs(val) * unit_mult,
                            clause="where",
                        )
                    )
                    break
    return out
