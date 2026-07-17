import { Viz3D } from './viz3d.js';

class SimilarWordsPage {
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
        document.getElementById('find-btn').addEventListener('click', () => {
            this.findSimilar();
        });

        document.getElementById('word-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.findSimilar();
            }
        });
    }

    async findSimilar() {
        const word = document.getElementById('word-input').value.trim();
        const resultsPanel = document.getElementById('results-panel');

        if (!word) {
            resultsPanel.innerHTML = '<p class="hint">Введите слово</p>';
            return;
        }

        resultsPanel.innerHTML = '<p>Поиск похожих слов...</p>';

        try {
            const response = await fetch(`/api/similar/${encodeURIComponent(word)}?top_k=5`);
            const data = await response.json();

            if (data.error) {
                resultsPanel.innerHTML = `<p style="color: #ff4444;">${data.error}</p>`;
                return;
            }

            // Add all words to visualization
            // API returns similar_words with x3d, y3d, z3d coordinates (including query word)
            this.viz.addWords(data.similar_words);

            // Display results (skip first item since it's the query word)
            let html = `<h3>Похожие на "${word}":</h3>`;
            html += '<div style="margin-top: 15px;">';
            data.similar_words.slice(1).forEach(({ word: simWord, similarity }) => {
                html += `
                    <div style="padding: 10px; margin: 5px 0; background: white; border-radius: 6px; border-left: 3px solid #667eea;">
                        <strong>${simWord}</strong>
                        <span style="float: right; color: #667eea;">сходство: ${similarity.toFixed(3)}</span>
                    </div>
                `;
            });
            html += '</div>';
            resultsPanel.innerHTML = html;

        } catch (error) {
            console.error('Error:', error);
            resultsPanel.innerHTML = '<p style="color: #ff4444;">Ошибка при поиске</p>';
        }
    }

    async getWordIndex(word) {
        try {
            const response = await fetch(`/api/word_vector/${encodeURIComponent(word)}`);
            const data = await response.json();
            if (data.vector) {
                // Need to get 3D coordinates - fetch from /api/words
                const wordsResponse = await fetch('/api/words');
                const allWords = await wordsResponse.json();
                const wordData = allWords.find(w => w.word === word);
                return wordData;
            }
        } catch (error) {
            console.error('Error getting word index:', error);
        }
        return null;
    }

}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    new SimilarWordsPage();
});
