import { Viz3D } from './viz3d.js';

class CosinePage {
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

        ['word1-input', 'word2-input'].forEach(id => {
            document.getElementById(id).addEventListener('keypress', (e) => {
                if (e.key === 'Enter') {
                    this.calculate();
                }
            });
        });
    }

    async calculate() {
        const word1 = document.getElementById('word1-input').value.trim();
        const word2 = document.getElementById('word2-input').value.trim();
        const resultsPanel = document.getElementById('results-panel');

        if (!word1 || !word2) {
            resultsPanel.innerHTML = '<p class="hint">Введите оба слова</p>';
            return;
        }

        resultsPanel.innerHTML = '<p>Вычисление...</p>';

        try {
            const response = await fetch('/api/cosine', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ word1, word2 })
            });

            const data = await response.json();

            if (data.error) {
                resultsPanel.innerHTML = `<p style="color: #ff4444;">${data.error}</p>`;
                return;
            }

            // Add both words to visualization
            if (data.words_data) {
                this.viz.addWords(data.words_data);
            }

            // Display results
            const similarity = data.cosine_similarity;
            const distance = data.cosine_distance;
            const percentage = ((similarity + 1) / 2) * 100;

            let html = `
                <div style="text-align: center;">
                    <h3 style="color: #667eea; margin-bottom: 10px;">${word1} ↔ ${word2}</h3>
                    <div style="font-size: 36px; font-weight: bold; color: #667eea; margin: 15px 0;">
                        ${similarity.toFixed(3)}
                    </div>
                    <p style="color: #666; margin-bottom: 15px;">Косинусное сходство</p>
                    <div style="width: 100%; height: 25px; background: #e0e0e0; border-radius: 12px; overflow: hidden;">
                        <div style="height: 100%; width: ${percentage}%; background: linear-gradient(90deg, #667eea 0%, #764ba2 100%); transition: width 0.5s ease;"></div>
                    </div>
                    <p style="color: #666; margin-top: 15px; font-size: 14px;">
                        Расстояние: ${distance.toFixed(3)}
                    </p>
                </div>
            `;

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
    new CosinePage();
});
