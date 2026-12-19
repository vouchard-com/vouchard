from vouchard.duplicates import find_duplicates, normalize_statement, similarity


def test_exact_duplicate_similarity_1():
    existing = [{"id": "C-1", "statement": "Active customer = placed order in last 90 days"}]
    matches = find_duplicates("Active customer = placed order in last 90 days", existing)
    assert len(matches) == 1
    assert matches[0].similarity == 1.0
    assert matches[0].match_type == "exact"


def test_3_months_matches_90_days():
    assert normalize_statement("ordered in 3 months") == normalize_statement("ordered in 90 days")


def test_similarity_symmetric():
    a = normalize_statement("Active customer placed order in 90 days")
    b = normalize_statement("Active customer placed order in 60 days")
    assert similarity(a, b) == similarity(b, a)
    assert 0.0 <= similarity(a, b) <= 1.0


def test_unrelated_returns_empty():
    existing = [{"id": "C-1", "statement": "MRR excludes one-time setup fees"}]
    assert find_duplicates("Churned customer has zero logins in 90 days", existing) == []
