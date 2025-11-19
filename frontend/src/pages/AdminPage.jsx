import React, { useEffect, useState } from "react";
import "../styles/AdminPage.css";

export default function AdminPage() {
  const [rules, setRules] = useState([]);
  const [editingIndex, setEditingIndex] = useState(null);
  const [password, setPassword] = useState("");
  const [authorized, setAuthorized] = useState(false);
  const [hasChanges, setHasChanges] = useState(false);
  const [newRule, setNewRule] = useState({
    id: "",
    if: [],
    ifText: "",
    then: "",
    serving: 1,
    ingredients: [
      { name: "", amount: "", unit: "" }
    ],
    recipe: "",
    video: "",
    image: ""
  });

  useEffect(() => {
    if (authorized) {
      fetch("http://127.0.0.1:5000/api/rules")
        .then((res) => res.json())
        .then((data) => {
          const loaded = (data.rules || []).map((r) => ({
            id: r.id || (r.then || '').replace(/\s+/g, '_').toLowerCase(),
            if: Array.isArray(r.if) ? r.if : (r.if ? r.if.toString().split(',').map(s=>s.trim()).filter(Boolean) : []),
            then: r.then || r['then'] || r.name || '',
            serving: r.serving || r.default_serving || 1,
            ingredients: Array.isArray(r.ingredients) ? r.ingredients : (r.ingredients ? r.ingredients : []),
            // if recipe is an object/array, stringify for editing in textarea
            recipe: (typeof r.recipe === 'object' && r.recipe !== null) ? JSON.stringify(r.recipe, null, 2) : (r.recipe || r['recipe'] || r.description || ''),
            video: r.video || r['video'] || '',
            image: r.image || r['image'] || ''
          }));
            setRules(loaded);
          setHasChanges(false);
        })
        .catch((err) => {
          console.error("Lỗi tải rules:", err);
          alert("❌ Không thể tải dữ liệu luật từ server!");
        });
    }
  }, [authorized]);

  const handleLogin = () => {
    if (password === "admin123") {
      setAuthorized(true);
    } else {
      alert("❌ Sai mật khẩu quản trị!");
    }
  };

  const saveChanges = async () => {
    const tryParseJSON = (v) => {
      if (v === undefined || v === null) return v;
      if (typeof v !== 'string') return v;
      const s = v.trim();
      if (!s) return '';
      try {
        return JSON.parse(s);
      } catch (_) {
        // not JSON, return original string
        return v;
      }
    };

    try {
      // prepare payload: parse recipe JSON strings back into objects when possible
      const payloadRules = rules.map((r) => ({
        ...r,
        recipe: tryParseJSON(r.recipe),
      }));

      const response = await fetch("http://127.0.0.1:5000/api/rules", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rules: payloadRules }),
      });
      
      const data = await response.json();
      
      if (response.ok) {
        alert("✅ " + data.message);
        setHasChanges(false);
      } else {
        alert("❌ " + (data.message || "Có lỗi xảy ra!"));
      }
    } catch (err) {
      alert("❌ Lỗi kết nối đến server: " + err.message);
    }
  };

  const handleChange = (index, field, value) => {
    const updated = [...rules];
    updated[index][field] = value;
    setRules(updated);
    setHasChanges(true);
  };

  const handleRuleFieldChange = (index, field, value) => {
    const updated = [...rules];
    updated[index][field] = value;
    setRules(updated);
    setHasChanges(true);
  };

  const handleIngredientChange = (ruleIndex, ingIndex, field, value) => {
    const updated = [...rules];
    if (!Array.isArray(updated[ruleIndex].ingredients)) updated[ruleIndex].ingredients = [];
    updated[ruleIndex].ingredients[ingIndex] = {
      ...(updated[ruleIndex].ingredients[ingIndex] || {}),
      [field]: value,
    };
    setRules(updated);
    setHasChanges(true);
  };

  const addIngredientToRule = (ruleIndex) => {
    const updated = [...rules];
    if (!Array.isArray(updated[ruleIndex].ingredients)) updated[ruleIndex].ingredients = [];
    updated[ruleIndex].ingredients.push({ name: "", amount: "", unit: "" });
    setRules(updated);
    setHasChanges(true);
  };

  const removeIngredientFromRule = (ruleIndex, ingIndex) => {
    const updated = [...rules];
    if (!Array.isArray(updated[ruleIndex].ingredients)) return;
    updated[ruleIndex].ingredients = updated[ruleIndex].ingredients.filter((_, i) => i !== ingIndex);
    setRules(updated);
    setHasChanges(true);
  };

  const addRule = () => {
    if (!newRule.id.trim() || !newRule.then.trim()) {
      alert("⚠️ Vui lòng nhập ID và tên món!");
      return;
    }

    if (rules.some((r) => r.id === newRule.id)) {
      alert("⚠️ ID này đã tồn tại! Vui lòng sử dụng ID khác.");
      return;
    }

    // ensure ingredients and if normalized
    let normalizedIf = [];
    if (typeof newRule.ifText === 'string' && newRule.ifText.trim()) {
      normalizedIf = newRule.ifText.split(',').map((s) => s.trim()).filter(Boolean);
    } else if (Array.isArray(newRule.if) && newRule.if.length > 0) {
      normalizedIf = newRule.if;
    } else {
      normalizedIf = [];
    }

    const normalized = {
      ...newRule,
      if: normalizedIf,
      serving: parseInt(newRule.serving, 10) || 1,
      ingredients: Array.isArray(newRule.ingredients) && newRule.ingredients.length > 0 ? newRule.ingredients : [{ name: "", amount: "", unit: "" }],
    };

    setRules([...rules, normalized]);
    setNewRule({ id: "", if: [], ifText: '', then: "", serving: 1, ingredients: [{ name: "", amount: "", unit: "" }], recipe: "", video: "", image: "" });
    setHasChanges(true);
  };

  const deleteRule = (index) => {
    if (window.confirm("🗑️ Bạn có chắc muốn xóa luật này không?")) {
      const updated = rules.filter((_, i) => i !== index);
      setRules(updated);
      setHasChanges(true);
    }
  };

  if (!authorized) {
    return (
      <div className="admin-login-container">
        <div className="login-card">
          <div className="login-header">
            <h2>🔐 Đăng nhập Quản trị viên</h2>
            <p>Vui lòng nhập mật khẩu để truy cập</p>
          </div>
          <div className="login-form">
            <input
              type="password"
              placeholder="Nhập mật khẩu"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              onKeyPress={(e) => {
                if (e.key === "Enter") handleLogin();
              }}
              className="password-input"
            />
            <button onClick={handleLogin} className="btn btn-login">
              🔓 Đăng nhập
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="admin-page">
      <div className="admin-container">
        <header className="admin-header">
          <h1>🧠 Quản lý Cơ sở Tri thức</h1>
          <p className="subtitle">Quản lý các luật và công thức nấu ăn</p>
        </header>

        <div className="admin-toolbar">
          <span className={`status ${hasChanges ? "unsaved" : "saved"}`}>
            {hasChanges ? "⚠️ Có thay đổi chưa lưu" : "✅ Đã lưu"}
          </span>
          <button onClick={saveChanges} className="btn btn-save">
            💾 Lưu tất cả thay đổi
          </button>
        </div>

        {/* Form thêm luật mới */}
        <div className="add-rule-section">
          <h2>➕ Thêm luật mới</h2>
          <div className="add-rule-form">
            <input
              placeholder="ID (ví dụ: R101)"
              className="input input-id"
              value={newRule.id}
              onChange={(e) => setNewRule({ ...newRule, id: e.target.value })}
            />
            <input
              placeholder="Tên món ăn"
              className="input input-dish"
              value={newRule.then}
              onChange={(e) => setNewRule({ ...newRule, then: e.target.value })}
            />
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <label style={{ minWidth: 80 }}>Số người:</label>
              <input
                type="number"
                min={1}
                value={newRule.serving}
                onChange={(e) => setNewRule({ ...newRule, serving: Math.max(1, parseInt(e.target.value || '1', 10)) })}
                style={{ width: 100 }}
              />
            </div>

            <div style={{ marginTop: 8, width: '100%' }}>
              <label>Nguyên liệu (thêm từng nguyên liệu):</label>
              {newRule.ingredients.map((ing, idx) => (
                <div key={idx} style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                  <input placeholder="Mã/nguyên liệu (ví dụ: co_thit_ga)" value={ing.name}
                    onChange={(e) => {
                      const copy = { ...newRule };
                      copy.ingredients = [...copy.ingredients];
                      copy.ingredients[idx] = { ...copy.ingredients[idx], name: e.target.value };
                      setNewRule(copy);
                    }}
                    className="input" style={{ flex: 1 }} />
                  <input placeholder="Số lượng (số)" value={ing.amount}
                    onChange={(e) => {
                      const copy = { ...newRule };
                      copy.ingredients = [...copy.ingredients];
                      copy.ingredients[idx] = { ...copy.ingredients[idx], amount: e.target.value };
                      setNewRule(copy);
                    }}
                    className="input" style={{ width: 120 }} />
                  <input placeholder="Đơn vị (ví dụ: g, muỗng)" value={ing.unit}
                    onChange={(e) => {
                      const copy = { ...newRule };
                      copy.ingredients = [...copy.ingredients];
                      copy.ingredients[idx] = { ...copy.ingredients[idx], unit: e.target.value };
                      setNewRule(copy);
                    }}
                    className="input" style={{ width: 120 }} />
                  <button className="btn btn-small" onClick={() => {
                    const copy = { ...newRule };
                    copy.ingredients = copy.ingredients.filter((_, i) => i !== idx);
                    setNewRule(copy);
                  }}>✖</button>
                </div>
              ))}
              <div style={{ marginTop: 6 }}>
                <button className="btn btn-add" onClick={() => setNewRule({ ...newRule, ingredients: [...newRule.ingredients, { name: '', amount: '', unit: '' }] })}>➕ Thêm nguyên liệu</button>
              </div>
            </div>

            <div style={{ marginTop: 8 }}>
              <label>Danh sách điều kiện (if) — mã nguyên liệu dùng để so khớp:</label>
              <input
                placeholder="co_thit_ga, co_gung"
                className="input input-ingredients"
                value={newRule.ifText || ''}
                onChange={(e) =>
                  setNewRule({
                    ...newRule,
                    ifText: e.target.value,
                  })
                }
              />
            </div>

            <div style={{ marginTop: 8 }}>
              <label>📖 Công thức (recipe):</label>
              <textarea
                className="input textarea"
                rows={4}
                placeholder="Mô tả các bước nấu ăn hoặc JSON array/object"
                value={newRule.recipe || ''}
                onChange={(e) => setNewRule({ ...newRule, recipe: e.target.value })}
              />
            </div>
            <input
              placeholder="Link YouTube (ví dụ: https://youtube.com/watch?v=...)"
              className="input input-video"
              value={newRule.video}
              onChange={(e) => setNewRule({ ...newRule, video: e.target.value })}
            />
            <input
              placeholder="URL ảnh minh họa (image)"
              className="input input-image"
              value={newRule.image}
              onChange={(e) => setNewRule({ ...newRule, image: e.target.value })}
            />
            <button onClick={addRule} className="btn btn-add">
              ➕ Thêm
            </button>
          </div>
        </div>

        {/* Danh sách luật */}
        <div className="rules-list">
          <h2>📋 Danh sách các luật ({rules.length})</h2>
          {rules.length === 0 ? (
            <p className="no-rules">Chưa có luật nào. Hãy thêm luật mới!</p>
          ) : (
            rules.map((rule, index) => (
              <div key={rule.id || index} className="rule-card">
                <div className="rule-header">
                  <div className="rule-title">
                    <span className="rule-id">{rule.id}</span>
                    <span className="rule-name">{rule.then}</span>
                  </div>
                  <button
                    onClick={() => deleteRule(index)}
                    className="btn btn-delete"
                    title="Xóa luật này"
                  >
                    🗑️ Xóa
                  </button>
                </div>

                <div className="rule-field">
                  <label>📝 Điều kiện (if):</label>
                  <input
                    className="input input-full"
                    value={rule.if?.join(", ") || ""}
                    onChange={(e) =>
                      handleChange(
                        index,
                        "if",
                        e.target.value.split(",").map((s) => s.trim())
                      )
                    }
                    placeholder="co_thit_ga, co_gung"
                  />
                </div>

                <div className="rule-field">
                  <label>🍽️ Kết luận (then - Tên món):</label>
                  <input
                    className="input input-full"
                    value={rule.then}
                    onChange={(e) => handleRuleFieldChange(index, "then", e.target.value)}
                    placeholder="Gà kho gừng"
                  />
                </div>

                <div className="rule-field" style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                  <div style={{ flex: '0 0 200px' }}>
                    <label>🍽️ Số người mặc định (serving):</label>
                    <input type="number" min={1} className="input" value={rule.serving || 1}
                      onChange={(e) => handleRuleFieldChange(index, 'serving', Math.max(1, parseInt(e.target.value || '1', 10)))} />
                  </div>
                  <div style={{ flex: 1 }}>
                    <label>🖼️ Ảnh minh họa (image URL):</label>
                    <input className="input input-full" value={rule.image || ''} onChange={(e) => handleRuleFieldChange(index, 'image', e.target.value)} placeholder="https://...jpg" />
                  </div>
                </div>

                <div className="rule-field">
                  <label>🍲 Nguyên liệu (ingredients):</label>
                  {Array.isArray(rule.ingredients) && rule.ingredients.length > 0 ? (
                    rule.ingredients.map((ing, ii) => (
                      <div key={ii} style={{ display: 'flex', gap: 8, marginTop: 6, alignItems: 'center' }}>
                        <input className="input" placeholder="Mã/nguyên liệu" value={ing.name || ''} onChange={(e) => handleIngredientChange(index, ii, 'name', e.target.value)} style={{ flex: 1 }} />
                        <input className="input" placeholder="Số lượng" value={ing.amount || ''} onChange={(e) => handleIngredientChange(index, ii, 'amount', e.target.value)} style={{ width: 110 }} />
                        <input className="input" placeholder="Đơn vị" value={ing.unit || ''} onChange={(e) => handleIngredientChange(index, ii, 'unit', e.target.value)} style={{ width: 120 }} />
                        <button className="btn btn-small" onClick={() => removeIngredientFromRule(index, ii)}>✖</button>
                      </div>
                    ))
                  ) : (
                    <p className="text-muted">Chưa có nguyên liệu</p>
                  )}
                  <div style={{ marginTop: 6 }}>
                    <button className="btn btn-add" onClick={() => addIngredientToRule(index)}>➕ Thêm nguyên liệu</button>
                  </div>
                </div>

                <div className="rule-field">
                  <label>📖 Công thức (recipe):</label>
                  <textarea
                    className="input textarea"
                    rows={4}
                    value={rule.recipe || ""}
                    onChange={(e) => handleRuleFieldChange(index, "recipe", e.target.value)}
                    placeholder="Mô tả các bước nấu ăn..."
                  />
                </div>

                <div className="rule-field">
                  <label>🎥 Link Video hướng dẫn (URL):</label>
                  <input
                    className="input input-full"
                    value={rule.video || ""}
                    onChange={(e) => handleRuleFieldChange(index, "video", e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                  />
                </div>
              </div>
            ))
          )}
        </div>

        <div className="admin-footer">
          <button onClick={saveChanges} className="btn btn-save btn-large">
            💾 Lưu tất cả thay đổi
          </button>
        </div>
      </div>
    </div>
  );
}
