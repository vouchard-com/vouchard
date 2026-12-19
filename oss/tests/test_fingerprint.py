from vouchard.fingerprint import extract_numbers, compare_fingerprint
from vouchard.types import NumericToken


def test_extracts_90_days():
    nums = extract_numbers("Active customer = ordered in last 90 days")
    assert len(nums) == 1
    assert nums[0].value == 90.0
    assert nums[0].unit == "day"


def test_extracts_multiple_numbers():
    nums = extract_numbers("30% discount over 6 months")
    assert len(nums) == 2


def test_compare_matches_90_vs_le_90():
    nums = extract_numbers("Active if ordered in last 90 days")
    tokens = [NumericToken(column="days_since_order", operator="<=", value=90.0)]
    res = compare_fingerprint(nums, tokens)
    assert res.match is True


def test_compare_flags_90_vs_le_60():
    nums = extract_numbers("Active if ordered in last 90 days")
    tokens = [NumericToken(column="days_since_order", operator="<=", value=60.0)]
    res = compare_fingerprint(nums, tokens)
    assert res.match is False
    assert res.mismatches[0]["claimValue"] == 90.0
    assert res.mismatches[0]["artifactValue"] == 60.0


def test_compare_checks_dollar_and_plain_numbers():
    nums = extract_numbers("Minimum order threshold is 500")
    tokens = [NumericToken(column="order_amount", operator=">=", value=250.0)]
    res = compare_fingerprint(nums, tokens)
    assert res.match is False
    assert res.mismatches[0]["claimValue"] == 500.0
    assert res.mismatches[0]["artifactValue"] == 250.0
