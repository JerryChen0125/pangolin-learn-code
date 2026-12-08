from utils.helpers import clean_json_string, generate_code


def test_clean_json_string_removes_markdown_fence():
    raw = '```json\n{"a": 1}\n```'
    assert clean_json_string(raw) == '{"a": 1}'


def test_clean_json_string_plain_text_untouched():
    assert clean_json_string('  {"a": 1}  ') == '{"a": 1}'


def test_generate_code_is_digits_with_given_length():
    code = generate_code(8)
    assert len(code) == 8
    assert code.isdigit()
