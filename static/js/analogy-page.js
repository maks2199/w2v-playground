import { Viz3D } from './viz3d.js';

class AnalogyPage {
    constructor() {
        this.viz = new Viz3D('canvas-3d');
        this.setupEventListeners();
        this.setupClearButton();
    }

    setupClearButton() {
        const clearBtn = document.getElementById('clear-all-words-btn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                if (confirm('Очистить все слова из 3D пространства?')) {
                    this.viz.clearAll();
                }
            });
        }
    }

    setupEventListeners() {
        document.getElementById('calculate-btn').addEventListener('click', () => {
            this.calculate();
        });

        document.getElementById('formula-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.calculate();
            }
        });

        // Example buttons
        document.querySelectorAll('.example-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const formula = e.target.dataset.formula;
                document.getElementById('formula-input').value = formula;
                this.calculate();
            });
        });
    }

    parseFormula(formula) {
        // Parse formula like "король - мужчина + женщина"
        // Returns {positive: ['король', 'женщина'], negative: ['мужчина']}
        const positive = [];
        const negative = [];

        // Split by + and - while preserving operators
        const tokens = formula.split(/([+-])/).map(t => t.trim()).filter(t => t.length > 0);

        let currentOp = '+'; // Start with positive
        for (const token of tokens) {
            if (token === '+') {
                currentOp = '+';
            } else if (token === '-') {
                currentOp = '-';
            } else {
                // It's a word
                if (currentOp === '+') {
                    positive.push(token);
                } else {
                    negative.push(token);
                }
            }
        }

        return { positive, negative };
    }

    async calculate() {
        const formula = document.getElementById('formula-input').value.trim();
        const resultsPanel = document.getElementById('results-panel');

        if (!formula) {
            resultsPanel.innerHTML = '<p class="hint">Введите формулу</p>';
            return;
        }

        const parsed = this.parseFormula(formula);

        if (parsed.positive.length === 0) {
            resultsPanel.innerHTML = '<p style="color: #ff4444;">Формула должна содержать хотя бы одно слово</p>';
            return;
        }

        // Use old analogy API format: b - a + c where b and c are positive, a is negative
        // For general formula, use first positive as b, first negative as a, rest as c
        const b = parsed.positive[0];
        const a = parsed.negative.length > 0 ? parsed.negative[0] : null;
        const c = parsed.positive.length > 1 ? parsed.positive.slice(1).join(' ') : (parsed.negative.length > 1 ? parsed.negative[1] : null);

        if (!a && parsed.positive.length < 2 && parsed.negative.length < 1) {
            resultsPanel.innerHTML = '<p style="color: #ff4444;">Формула должна содержать операции + или -</p>';
            return;
        }

        resultsPanel.innerHTML = '<p>Вычисление...</p>';
        colorTable.style.display = 'none';

        try {
            const response = await fetch('/api/analogy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    a: a || parsed.positive[0],
                    b: b,
                    c: c || parsed.positive[parsed.positive.length - 1],
                    top_k: 5
                })
            });

            const data = await response.json();

            if (data.error) {
                resultsPanel.innerHTML = `<p style="color: #ff4444;">${data.error}</p>`;
                return;
            }

            // Add all words to visualization
            if (data.results) {
                this.viz.addWords(data.results);
            }

            // Filter out input words and result words
            const resultWords = data.results.filter(r => !r.is_input);

            // Display results
            let html = `
                <div style="margin-bottom: 15px; text-align: center;">
                    <h3 style="color: #667eea;">${formula}</h3>
                    <p style="color: #666; font-family: 'Courier New', monospace; margin-top: 5px;">
                        Формула: ${data.formula}
                    </p>
                </div>
                <h4 style="margin: 15px 0 10px 0;">Результаты:</h4>
            `;

            resultWords.forEach(({ word, similarity }, index) => {
                html += `
                    <div style="padding: 12px; margin: 8px 0; background: white; border-radius: 6px; border-left: 4px solid #667eea;">
                        <span style="font-weight: bold; color: #667eea;">${index + 1}.</span>
                        <strong style="margin-left: 8px;">${word}</strong>
                        <span style="float: right; color: #667eea;">сходство: ${similarity.toFixed(3)}</span>
                    </div>
                `;
            });

            resultsPanel.innerHTML = html;

        } catch (error) {
            console.error('Error:', error);
            resultsPanel.innerHTML = '<p style="color: #ff4444;">Ошибка при вычислении</p>';
        }
    }

    async getWordsData(words) {
        try {
            const response = await fetch('/api/words');
            const allWords = await response.json();
            return words.map(word => allWords.find(w => w.word === word)).filter(w => w);
        } catch (error) {
            console.error('Error getting words data:', error);
            return [];
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new AnalogyPage();
});
