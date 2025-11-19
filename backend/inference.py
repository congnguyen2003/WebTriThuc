import json
import unicodedata
import os


def simplify(text):
    """Chuẩn hóa tiếng Việt: bỏ dấu, chuyển chữ thường, thay khoảng trắng = '_'"""
    if text is None:
        return text
    text = str(text).lower().strip()
    text = unicodedata.normalize('NFD', text)
    text = ''.join(ch for ch in text if unicodedata.category(ch) != 'Mn')  # bỏ dấu
    text = text.replace(' ', '_')
    return text


# 🔹 Đọc ánh xạ tên hiển thị tiếng Việt
INGREDIENT_NAMES_PATH = os.path.join(os.path.dirname(__file__), "ingredient_names.json")
if os.path.exists(INGREDIENT_NAMES_PATH):
    with open(INGREDIENT_NAMES_PATH, "r", encoding="utf-8") as f:
        INGREDIENT_NAMES = json.load(f)
else:
    INGREDIENT_NAMES = {}

# build reverse mapping from normalized display name -> code
NAME_TO_CODE = {}
for _code, _name in INGREDIENT_NAMES.items():
    try:
        NAME_TO_CODE[simplify(_name)] = _code
    except Exception:
        NAME_TO_CODE[str(_name).lower()] = _code


class KnowledgeBase:
    def __init__(self, rules_path, synonyms_path):
        # nạp luật và bảng từ đồng nghĩa
        with open(rules_path, 'r', encoding='utf-8') as f:
            data = json.load(f)
            # nếu rules.json có key 'rules' thì lấy trong đó
            self.rules = data['rules'] if isinstance(data, dict) and 'rules' in data else data

        with open(synonyms_path, 'r', encoding='utf-8') as f:
            self.synonyms = json.load(f)

    # ------------------------------
    # Chuẩn hóa nguyên liệu
    # ------------------------------
    def normalize_ingredients(self, raw_list):
        normalized = []

        for item in raw_list:
            key = simplify(item)

            if key in self.synonyms:
                mapped = self.synonyms[key]

                # Nếu synonyms[key] là list → thêm từng phần tử
                if isinstance(mapped, list):
                    normalized.extend(mapped)
                # Nếu là string → thêm trực tiếp
                elif isinstance(mapped, str):
                    normalized.append(mapped)
            else:
                normalized.append(key)

        # Loại trùng lặp để tránh lặp nguyên liệu
        return list(set(normalized))


    # ------------------------------
    # Suy diễn tiến (forward chaining)
    # ------------------------------
    def forward_chain(self, facts, servings=1):
        """Perform forward chaining and include scaled ingredient quantities.

        `servings` is the number of people to scale the per-1-person amounts from rules.
        """
        facts = set(self.normalize_ingredients(facts))
        derived = []
        applied = True
        current = set(facts)

        while applied:
            applied = False
            for r in self.rules:
                # nếu rule có key khác hoặc rỗng thì bỏ qua
                if "if" not in r or "then" not in r:
                    continue
                conds = set(r["if"])
                if conds.issubset(current) and r["then"] not in current:
                    current.add(r["then"])
                    applied = True

                    # Build ingredient info. New rules may include an `ingredients` dict
                    # that provides amounts for 1 person. If present, scale it by `servings`.
                    ing_info = None
                    if isinstance(r.get("ingredients"), dict):
                        ing_info = scale_ingredients(r.get("ingredients"), servings)
                    elif isinstance(r.get("ingredients"), list):
                        ing_info = scale_ingredients_from_list(r.get("ingredients"), servings)

                    derived.append({
                        "dish": r["then"],
                        "recipe": r.get("recipe", "Chưa có công thức cụ thể."),
                        # keep backward-compatible list of ingredient codes
                        "ingredients": list(conds),
                        # scaled amounts per ingredient code (if available)
                        "ingredient_amounts": ing_info,
                        "video": r.get("video", None),
                        "image": r.get("image", None)
                    })
        return derived
    # ------------------------------
    # Suy diễn lùi (backward chaining)
    # ------------------------------
    def backward_chain(self, facts, goal):
        facts = set(self.normalize_ingredients(facts))
        visited = set()

        def prove(g):
            if g in facts:
                return True, [f"fact: {g}"]
            if g in visited:
                return False, []
            visited.add(g)

            candidates = [r for r in self.rules if r['then'] == g]
            for r in candidates:
                subproof = []
                all_ok = True
                for cond in r['if']:
                    ok, p = prove(cond)
                    if not ok:
                        all_ok = False
                        break
                    subproof += p
                if all_ok:
                    return True, [f"rule => {g}"] + subproof
            return False, []

        return prove(goal)

    # ------------------------------
    # Gợi ý gần đúng (partial match)
    # ------------------------------
    def partial_match(self, facts, top_k=None):
        facts = set(self.normalize_ingredients(facts))
        results = []
        for r in self.rules:
            required = set(r['if'])
            inter = len(required & set(facts))
            if inter > 0:
                uni = len(required | set(facts))
                jaccard = inter / uni if uni > 0 else 0
                missing = list(required - set(facts))
                results.append({
                    'dish': r['then'],
                    'score': round(jaccard, 3),
                    'match_count': inter,
                    'required_count': len(required),
                    'missing': [readable_ingredient(m) for m in missing]
                })

        sorted_results = sorted(results, key=lambda x: (-x['match_count'], -x['score']))
        return sorted_results[:top_k] if top_k else sorted_results


def parse_numeric_amount(s):
    """Try to parse a leading numeric (int/float/fraction) from a string.
    Returns (number: float, unit: str) or (None, original_str) if not parsable.
    Examples:
      '100g' -> (100.0, 'g')
      '1/2 quả' -> (0.5, 'quả')
      '1.5 kg' -> (1.5, 'kg')
    """
    import re
    from fractions import Fraction

    if not isinstance(s, str):
        return None, s

    s = s.strip()
    # match a numeric token at start (digits, decimal or fraction)
    m = re.match(r"^([0-9]+(?:[\.,][0-9]+)?(?:/[0-9]+)?)(?:\s*)(.*)$", s)
    if not m:
        return None, s
    num_str = m.group(1)
    unit = m.group(2).strip()

    try:
        if '/' in num_str:
            value = float(Fraction(num_str))
        else:
            value = float(num_str.replace(',', '.'))
        return value, unit
    except Exception:
        return None, s


def format_scaled(value):
    # Display as integer when whole, otherwise show up to 2 decimals
    if value is None:
        return None
    if abs(value - round(value)) < 1e-8:
        return str(int(round(value)))
    return f"{round(value,2)}"


def scale_ingredients(ings, servings=1):
    """Scale an ingredients dict (amount per 1 person) by `servings`.

    Returns a new dict mapping ingredient code -> scaled amount (string).
    If an amount cannot be parsed numerically, returns the original string suffixed
    with a multiplier note when servings != 1.
    """
    scaled = {}
    for code, amt in ings.items():
        if not isinstance(amt, str):
            # if already numeric, multiply
            try:
                scaled_val = float(amt) * servings
                scaled[code] = format_scaled(scaled_val)
            except Exception:
                scaled[code] = f"{amt} x{servings}"
            continue

        num, rest = parse_numeric_amount(amt)
        if num is None:
            # fallback: append multiplier note
            scaled[code] = amt if servings == 1 else f"{amt} (x{servings})"
        else:
            scaled_val = num * servings
            unit = rest
            scaled[code] = (format_scaled(scaled_val) + (" " + unit if unit else "")).strip()

    return scaled


def scale_ingredients_from_list(items, servings=1):
    """Scale ingredients provided as a list of objects with keys: name, amount, unit.

    Returns a dict mapping ingredient code (if resolvable) or normalized name -> scaled string.
    """
    scaled = {}
    for it in items:
        # expect {'name': ..., 'amount': number, 'unit': ...}
        name = it.get('name') if isinstance(it, dict) else str(it)
        amt = it.get('amount') if isinstance(it, dict) else None
        unit = it.get('unit') if isinstance(it, dict) else ''

        key_norm = simplify(name) if isinstance(name, str) else str(name)
        code = NAME_TO_CODE.get(key_norm)
        out_key = code if code else key_norm

        try:
            if isinstance(amt, (int, float)):
                scaled_val = amt * servings
                # show integer when whole
                if abs(scaled_val - round(scaled_val)) < 1e-8:
                    amt_str = str(int(round(scaled_val)))
                else:
                    amt_str = str(round(scaled_val, 2))
                scaled[out_key] = (amt_str + (" " + unit if unit else "")).strip()
            else:
                # fallback: show original name with multiplier
                scaled[out_key] = (str(amt) + (" " + unit if unit else "")).strip() if servings == 1 else f"{amt} x{servings} {unit}".strip()
        except Exception:
            scaled[out_key] = f"{amt} x{servings} {unit}".strip()

    return scaled
    


def infer_backward(goal, rules, servings=1):
    """
    Thực hiện suy diễn lùi (backward chaining)
    goal: tên món cần suy diễn (chuỗi)
    rules: danh sách luật từ rules.json
    """
    goal = goal.strip().lower()
    results = []

    for rule in rules:
        dish_name = rule["then"].lower()
        if goal in dish_name:
            # compute scaled ingredient amounts if rule supplies ingredients
            ing_amounts = None
            if isinstance(rule.get('ingredients'), dict):
                ing_amounts = scale_ingredients(rule.get('ingredients'), servings)
            elif isinstance(rule.get('ingredients'), list):
                ing_amounts = scale_ingredients_from_list(rule.get('ingredients'), servings)

            results.append({
                "dish": rule["then"],
                "ingredients": rule.get("if", []),
                "ingredient_amounts": ing_amounts,
                "serving": rule.get('serving', 1),
                "recipe": rule.get("recipe", "Không có công thức"),
                "video": rule.get("video", None),
                "image": rule.get('image', None)
            })

    return results

def readable_ingredient(code):
    """Chuyển mã như 'co_sa' -> 'sả'"""
    return INGREDIENT_NAMES.get(code, code)
