from flask import Flask, request, jsonify
from inference import KnowledgeBase
import json
from flask_cors import CORS
import os

app = Flask(__name__)
CORS(app)

# Use absolute paths relative to this file so running from repo root works
BASE_DIR = os.path.dirname(__file__)
RULES_PATH = os.path.join(BASE_DIR, 'rules.json')
SYNONYMS_PATH = os.path.join(BASE_DIR, 'synonyms.json')

# Load rules and synonyms (for quick access / debugging)
with open(RULES_PATH, 'r', encoding='utf-8') as f:
    rules = json.load(f).get('rules', [])
with open(SYNONYMS_PATH, 'r', encoding='utf-8') as f:
    synonyms = json.load(f)

# ✅ Tạo knowledge base (truyền cả 2 đường dẫn)
kb = KnowledgeBase(RULES_PATH, SYNONYMS_PATH)

@app.route("/api/suggest", methods=["POST"])
def suggest():
    data = request.get_json()
    facts_raw = data.get("ingredients", [])
    # number of people to scale ingredient amounts (default 1)
    try:
        servings = int(data.get("servings", 1))
        if servings < 1:
            servings = 1
    except Exception:
        servings = 1
    facts = kb.normalize_ingredients(facts_raw)
    forward = kb.forward_chain(facts, servings=servings)
    partial = kb.partial_match(facts)
    return jsonify({"forward": forward, "partial": partial})


from inference import KnowledgeBase, infer_backward  # thêm hàm mới

@app.route("/api/backward", methods=["POST"])
def backward():
    data = request.get_json()
    goal = data.get("goal", "").strip()
    try:
        servings = int(data.get("servings", 1))
        if servings < 1:
            servings = 1
    except Exception:
        servings = 1

    with open(RULES_PATH, "r", encoding="utf-8") as f:
        rules = json.load(f).get("rules", [])

    if not goal:
        return jsonify({"error": "Vui lòng nhập tên món cần suy diễn."}), 400

    results = infer_backward(goal, rules, servings=servings)
    if not results:
        return jsonify({"message": "Không tìm thấy món nào phù hợp."}), 404

    return jsonify(results)


@app.route('/api/check', methods=['POST'])
def check():
    data = request.json or {}
    facts = kb.normalize_ingredients(data.get('ingredients', []))
    target = data.get('target')
    can_make, proof = kb.backward_chain(facts, target)
    return jsonify({'can_make': can_make, 'proof': proof})

# ✅ API để lấy toàn bộ luật từ file rules.json
@app.route("/api/rules", methods=["GET"])
def get_rules():
    try:
        with open('rules.json', "r", encoding="utf-8") as f:
            data = json.load(f)
        return jsonify(data)
    except Exception as e:
        return jsonify({"error": str(e)}), 500


@app.route('/api/health', methods=['GET'])
def health():
    """Simple health check to verify server is up."""
    return jsonify({'status': 'ok'}), 200

# ✅ API để cập nhật toàn bộ luật vào file rules.json
@app.route("/api/rules", methods=["POST"])
def update_rules():
    try:
        data = request.get_json()
        new_rules = data.get("rules", [])
        
        # Lưu vào file
        with open('rules.json', "w", encoding="utf-8") as f:
            json.dump({"rules": new_rules}, f, ensure_ascii=False, indent=4)
        # Update in-memory knowledge base so changes take effect immediately
        try:
            kb.rules = new_rules
        except Exception:
            # if kb isn't available for some reason, ignore — file is still written
            pass

        return jsonify({"message": "✅ Cập nhật thành công!", "status": "success"})
    except Exception as e:
        return jsonify({"message": f"❌ Lỗi: {str(e)}", "status": "error"}), 500

if __name__ == '__main__':
    # bind to 0.0.0.0 to be reachable from outside the container/VM if needed
    app.run(debug=True, host='0.0.0.0', port=5000)