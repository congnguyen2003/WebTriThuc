import React, { useState, useEffect } from "react";
import "../styles/UserPage.css";

export default function UserPage() {
  const [ingredients, setIngredients] = useState("");
  const [result, setResult] = useState(null);
  const [servings, setServings] = useState(1);
  const [goal, setGoal] = useState("");
  const [backwardResult, setBackwardResult] = useState([]);
  const [synonyms, setSynonyms] = useState({});
  const [ingredientNames, setIngredientNames] = useState({});
  const [loading, setLoading] = useState(false);
  const [activeTab, setActiveTab] = useState("forward");
  const [modalOpen, setModalOpen] = useState(false);
  const [modalSrc, setModalSrc] = useState("");

  const openModal = (src) => {
    setModalSrc(src);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setModalSrc("");
  };

  useEffect(() => {
    fetch("/synonyms.json")
      .then((res) => res.json())
      .then((data) => setSynonyms(data))
      .catch(() => console.warn("Không thể tải synonyms.json"));
  }, []);

  useEffect(() => {
    fetch("/ingredient_names.json")
      .then((res) => res.json())
      .then((data) => setIngredientNames(data))
      .catch(() => console.warn("Không thể tải ingredient_names.json"));
  }, []);

  // close modal on Esc
  useEffect(() => {
    function onKey(e) {
      if (e.key === "Escape") closeModal();
    }
    if (modalOpen) window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [modalOpen]);

  const toVietnamese = (key) => {
    if (!key) return key;
    if (ingredientNames && ingredientNames[key]) return ingredientNames[key];
    if (typeof key === "string" && key.includes(" ")) return key;
    for (const [synKey, synVal] of Object.entries(synonyms)) {
      if (Array.isArray(synVal) && synVal.includes(key)) return synKey;
      if (typeof synVal === "string" && synVal === key) return synKey;
    }
    return key.replace(/^co_/, "").replace(/_/g, " ");
  };

  const handleSuggest = async () => {
    setLoading(true);
    try {
      // Try health check first (supports dev proxy). If health fails, fall back to direct backend URL.
      const BACKEND_FALLBACK = "http://127.0.0.1:5000";

      async function tryFetch(path, options) {
        // First try relative path (works when CRA proxy is configured)
        try {
          const r = await fetch(path, options);
          return r;
        } catch (e) {
          // fallback to absolute backend address
          const url = BACKEND_FALLBACK + path;
          const r2 = await fetch(url, options);
          return r2;
        }
      }

      // health check
      try {
        const h = await tryFetch("/api/health", { method: "GET" });
        if (!h.ok) throw new Error("health check failed");
      } catch (err) {
        throw new Error("Không thể kết nối tới server Flask. Hãy đảm bảo backend đang chạy (python backend/app.py).");
      }

      const res = await tryFetch("/api/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ingredients: ingredients
            .split(/[,;\n]/)
            .map((i) => i.trim())
            .filter(Boolean),
          servings,
        }),
      });

      if (!res.ok) {
        const txt = await res.text();
        throw new Error(`Server lỗi: ${res.status} ${txt}`);
      }

      const data = await res.json();
      setResult(data);
    } catch (error) {
      console.error("Lỗi:", error);
      setResult({ error: error.message || "Không thể kết nối tới server Flask." });
    } finally {
      setLoading(false);
    }
  };

  const handleBackward = async () => {
    if (!goal.trim()) {
      alert("Vui lòng nhập tên món ăn!");
      return;
    }
    try {
      const res = await fetch("/api/backward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goal, servings }),
      });
      const data = await res.json();
      if (res.ok) setBackwardResult(data);
      else alert(data.message || "Không tìm thấy món phù hợp");
    } catch (err) {
      console.error(err);
      alert("Lỗi kết nối đến server.");
    }
  };

  return (
    <div className="user-page">
      <div className="user-container">
        <header className="user-header">
          <h1>🍳 Hệ gợi ý món ăn theo nguyên liệu</h1>
          <p className="subtitle">Khám phá các công thức nấu ăn phù hợp với nguyên liệu bạn có</p>
        </header>

        <div className="tab-navigation">
          <button
            className={`tab-btn ${activeTab === "forward" ? "active" : ""}`}
            onClick={() => setActiveTab("forward")}
          >
            ⬇️ Suy diễn tiến
          </button>
          <button
            className={`tab-btn ${activeTab === "backward" ? "active" : ""}`}
            onClick={() => setActiveTab("backward")}
          >
            ⬆️ Suy diễn lùi
          </button>
        </div>

        {activeTab === "forward" && (
          <section className="forward-section">
            <div className="section-card">
              <h2>⬇️ Tìm món ăn từ nguyên liệu</h2>
              <p className="instruction">Nhập danh sách nguyên liệu bạn có (cách nhau bằng dấu phẩy, dấu chấm phẩy hoặc xuống dòng)</p>

              <textarea
                rows="4"
                className="ingredient-input"
                placeholder="Ví dụ:&#10;Thịt gà, sả, ớt, gừng&#10;hoặc&#10;thit_ga; sa; ot"
                value={ingredients}
                onChange={(e) => setIngredients(e.target.value)}
              />

              <div className="servings-input" style={{ marginTop: 8, marginBottom: 8 }}>
                <label style={{ marginRight: 8 }}>Số người:</label>
                <input
                  type="number"
                  min={1}
                  value={servings}
                  onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setServings(isNaN(v) || v < 1 ? 1 : v);
                  }}
                  style={{ width: 80 }}
                />
              </div>

              <button
                onClick={handleSuggest}
                disabled={loading}
                className="btn btn-primary"
              >
                {loading ? "⏳ Đang suy diễn..." : "🔍 Gợi ý món ăn"}
              </button>

              {result && !result.error && (
                <div className="results-section">
                  <div className="result-category">
                    <h3 className="result-title">✅ Món có thể nấu được</h3>
                    {result.forward && result.forward.length > 0 ? (
                      <div className="table-responsive">
                        <table className="results-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Hình</th>
                              <th>Tên món ăn</th>
                              <th>Nguyên liệu (mã)</th>
                              <th>Định lượng</th>
                              <th>Công thức</th>
                              <th>Video</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.forward.map((item, i) => (
                              <tr key={i}>
                                <td className="index">{i + 1}</td>
                                <td className="image-cell">
                                  {item.image ? (
                                    <img
                                      src={item.image}
                                      alt={item.dish}
                                      style={{ width: 80, height: 60, objectFit: 'cover', borderRadius: 4, cursor: 'pointer' }}
                                      onClick={() => openModal(item.image)}
                                    />
                                  ) : (
                                    <span className="text-muted">Không có</span>
                                  )}
                                </td>
                                <td className="dish-name">{item.dish}</td>
                                <td className="ingredients-cell">
                                  {item.ingredients && item.ingredients.length > 0 ? (
                                    <span className="ingredient-tags">
                                      {item.ingredients.map((ing, idx) => (
                                        <span key={idx} className="tag">{toVietnamese(ing)}</span>
                                      ))}
                                    </span>
                                  ) : (
                                    <span className="text-muted">Không rõ</span>
                                  )}
                                </td>
                                <td className="quantity-cell">
                                  {item.ingredient_amounts && Object.keys(item.ingredient_amounts).length > 0 ? (
                                    <span className="ingredient-tags">
                                      {Object.entries(item.ingredient_amounts).map(([code, amt], idx) => (
                                        <span key={idx} className="tag">{toVietnamese(code)}: {amt}</span>
                                      ))}
                                    </span>
                                  ) : (
                                    <span className="text-muted">Không có định lượng</span>
                                  )}
                                </td>
                                <td className="recipe-cell">
                                  <details className="recipe-details">
                                    <summary>Xem công thức</summary>
                                    <div className="recipe-text">
                                      {item.recipe ? (
                                        typeof item.recipe === "string" ? (
                                          <p>{item.recipe}</p>
                                        ) : Array.isArray(item.recipe) ? (
                                          <ol>
                                            {item.recipe.map((step, sidx) => (
                                              <li key={sidx}>{step}</li>
                                            ))}
                                          </ol>
                                        ) : typeof item.recipe === "object" ? (
                                          <ol>
                                            {Object.keys(item.recipe)
                                              .sort()
                                              .map((k) => (
                                                <li key={k}>{item.recipe[k]}</li>
                                              ))}
                                          </ol>
                                        ) : (
                                          <p>Không có công thức</p>
                                        )
                                      ) : (
                                        <p>Không có công thức</p>
                                      )}
                                    </div>
                                  </details>
                                </td>
                                <td className="video-cell">
                                  {item.video ? (
                                    <iframe
                                      width="150"
                                      height="84"
                                      src={
                                        item.video.includes("watch?v=")
                                          ? item.video.replace("watch?v=", "embed/")
                                          : item.video
                                      }
                                      title={item.dish}
                                      allowFullScreen
                                      className="video-frame"
                                    ></iframe>
                                  ) : (
                                    <span className="text-muted">Không có video</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="no-results">Không có món nào phù hợp 😢</p>
                    )}
                  </div>

                  <div className="result-category">
                    <h3 className="result-title">💡 Gợi ý gần đúng</h3>
                    {result.partial && result.partial.length > 0 ? (
                      <div className="table-responsive">
                        <table className="results-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Món gợi ý</th>
                              <th>Độ khớp</th>
                              <th>Thiếu nguyên liệu</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.partial.map((p, i) => (
                              <tr key={i}>
                                <td className="index">{i + 1}</td>
                                <td className="dish-name">{p.dish}</td>
                                <td className="score-cell">
                                  <div className="progress-bar">
                                    <div 
                                      className="progress-fill" 
                                      style={{ width: `${p.score * 100}%` }}
                                    ></div>
                                  </div>
                                  <span className="score-text">{(p.score * 100).toFixed(0)}%</span>
                                </td>
                                <td className="missing-cell">
                                  {p.missing && p.missing.length > 0 ? (
                                    <span className="missing-tags">
                                      {p.missing.map((m, idx) => (
                                        <span key={idx} className="missing-tag">{toVietnamese(m)}</span>
                                      ))}
                                    </span>
                                  ) : (
                                    <span className="text-muted">Đầy đủ</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <p className="no-results">Không có gợi ý tương đồng.</p>
                    )}
                  </div>
                </div>
              )}

              {result?.error && (
                <div className="error-box">
                  <p>❌ {result.error}</p>
                </div>
              )}
            </div>
          </section>
        )}

        {activeTab === "backward" && (
          <section className="backward-section">
            <div className="section-card">
              <h2>⬆️ Tìm nguyên liệu từ tên món</h2>
              <p className="instruction">Nhập tên một món ăn bất kỳ để xem cần những nguyên liệu nào</p>

              <div className="input-group">
                <input
                  type="text"
                  placeholder="Ví dụ: Gà kho gừng, Bò xào hành tây, ..."
                  value={goal}
                  onChange={(e) => setGoal(e.target.value)}
                  className="goal-input"
                  onKeyPress={(e) => {
                    if (e.key === "Enter") handleBackward();
                  }}
                />
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginLeft: 8 }}>
                  <label style={{ marginRight: 4 }}>Số người:</label>
                  <input type="number" min={1} value={servings} onChange={(e) => {
                    const v = parseInt(e.target.value, 10);
                    setServings(isNaN(v) || v < 1 ? 1 : v);
                  }} style={{ width: 80 }} />
                </div>
                <button
                  onClick={handleBackward}
                  className="btn btn-success"
                >
                  🔍 Tìm kiếm
                </button>
              </div>

              {backwardResult.length > 0 && (
                <div className="results-section">
                  <h3 className="result-title">✨ Kết quả tìm kiếm</h3>
                  <div className="table-responsive">
                    <table className="results-table">
                      <thead>
                        <tr>
                          <th>Tên món ăn</th>
                          <th>Nguyên liệu cần thiết</th>
                          <th>Định lượng</th>
                          <th>Hình</th>                 
                          <th>Công thức</th>
                          <th>Video hướng dẫn</th>
                        </tr>
                      </thead>
                      <tbody>
                        {backwardResult.map((item, index) => (
                          <tr key={index}>
                            <td className="dish-name">{item.dish}</td>
                            <td className="ingredients-cell">
                              {item.ingredients ? (
                                <span className="ingredient-tags">
                                  {item.ingredients.map((ing, idx) => (
                                    <span key={idx} className="tag">{toVietnamese(ing)}</span>
                                  ))}
                                </span>
                              ) : (
                                <span className="text-muted">Không rõ</span>
                              )}
                            </td>
                            <td className="quantity-cell">
                              {item.ingredient_amounts && Object.keys(item.ingredient_amounts).length > 0 ? (
                                <span className="ingredient-tags">
                                  {Object.entries(item.ingredient_amounts).map(([code, amt], idx) => (
                                    <span key={idx} className="tag">{toVietnamese(code)}: {amt}</span>
                                  ))}
                                </span>
                              ) : (
                                <span className="text-muted">Không có định lượng</span>
                              )}
                            </td>
                            <td className="image-cell">
                              {item.image ? (
                                <img src={item.image} alt={item.dish} style={{ width: 80, height: 60, objectFit: 'cover', borderRadius: 4, cursor: 'pointer' }} onClick={() => openModal(item.image)} />
                              ) : (
                                <span className="text-muted">Không có</span>
                              )}
                            </td>
                            <td className="recipe-cell">
                              <details className="recipe-details">
                                <summary>Xem công thức</summary>
                                <div className="recipe-text">
                                  {item.recipe ? (
                                    typeof item.recipe === "string" ? (
                                      <p>{item.recipe}</p>
                                    ) : Array.isArray(item.recipe) ? (
                                      <ol>
                                        {item.recipe.map((step, sidx) => (
                                          <li key={sidx}>{step}</li>
                                        ))}
                                      </ol>
                                    ) : typeof item.recipe === "object" ? (
                                      <ol>
                                        {Object.keys(item.recipe)
                                          .sort()
                                          .map((k) => (
                                            <li key={k}>{item.recipe[k]}</li>
                                          ))}
                                      </ol>
                                    ) : (
                                      <p>Không có công thức</p>
                                    )
                                  ) : (
                                    <p>Không có công thức</p>
                                  )}
                                </div>
                              </details>
                            </td>
                            <td className="video-cell">
                              {item.video ? (
                                <iframe
                                  width="150"
                                  height="84"
                                  src={
                                    item.video.includes("watch?v=")
                                      ? item.video.replace("watch?v=", "embed/")
                                      : item.video
                                  }
                                  title={item.dish}
                                  allowFullScreen
                                  className="video-frame"
                                ></iframe>
                              ) : (
                                <span className="text-muted">Không có video</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          </section>
        )}
      </div>
      {/* Image modal */}
      {modalOpen && (
        <div
          onClick={closeModal}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.6)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          }}
        >
          <div onClick={(e) => e.stopPropagation()} style={{ position: 'relative' }}>
            <img src={modalSrc} alt="preview" style={{ maxWidth: '90vw', maxHeight: '90vh', borderRadius: 6 }} />
            <button
              onClick={closeModal}
              style={{
                position: 'absolute',
                top: -10,
                right: -10,
                background: '#fff',
                border: 'none',
                borderRadius: '50%',
                width: 30,
                height: 30,
                cursor: 'pointer',
              }}
              aria-label="Close image preview"
            >
              Ư
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

