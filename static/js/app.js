class WordVectorVisualization {
    constructor() {
        this.canvas = document.getElementById('word-canvas');
        this.ctx = this.canvas.getContext('2d');
        this.words = [];
        this.selectedWords = new Set();
        this.hoveredWord = null;
        this.nearestWords = [];
        this.operationResult = null;

        // Pan and zoom
        this.offsetX = 0;
        this.offsetY = 0;
        this.scale = 100;
        this.isDragging = false;
        this.dragStart = { x: 0, y: 0 };
        this.cursorPos = null;

        this.initCanvas();
        this.loadWords();
        this.setupEventListeners();
        this.animate();
    }

    initCanvas() {
        const resizeCanvas = () => {
            const container = this.canvas.parentElement;
            this.canvas.width = container.clientWidth;
            this.canvas.height = container.clientHeight;
            this.offsetX = this.canvas.width / 2;
            this.offsetY = this.canvas.height / 2;
        };

        resizeCanvas();
        window.addEventListener('resize', resizeCanvas);
    }

    async loadWords() {
        try {
            const response = await fetch('/api/words');
            this.words = await response.json();
            console.log(`Loaded ${this.words.length} words`);

            // Populate word suggestions
            const datalist = document.getElementById('word-suggestions');
            this.words.forEach(word => {
                const option = document.createElement('option');
                option.value = word.word;
                datalist.appendChild(option);
            });
        } catch (error) {
            console.error('Error loading words:', error);
        }
    }

    setupEventListeners() {
        // Mouse events for interaction
        this.canvas.addEventListener('mousemove', (e) => this.handleMouseMove(e));
        this.canvas.addEventListener('mousedown', (e) => this.handleMouseDown(e));
        this.canvas.addEventListener('mouseup', (e) => this.handleMouseUp(e));
        this.canvas.addEventListener('wheel', (e) => this.handleWheel(e));
        this.canvas.addEventListener('mouseleave', () => {
            this.hoveredWord = null;
            this.cursorPos = null;
            document.getElementById('hover-info').style.display = 'none';
        });

        // Operation controls
        document.getElementById('calculate-btn').addEventListener('click', () => {
            this.calculateOperation();
        });

        // Search
        document.getElementById('search-input').addEventListener('input', (e) => {
            this.searchWords(e.target.value);
        });

        // Word inputs autocomplete
        ['word1', 'word2'].forEach(id => {
            const element = document.getElementById(id);
            if (element) {
                element.addEventListener('input', (e) => {
                    if (e.target.value.length > 2) {
                        this.updateSuggestions(e.target.value);
                    }
                });
            }
        });

        // Similar words button
        const findSimilarBtn = document.getElementById('find-similar-btn');
        if (findSimilarBtn) {
            findSimilarBtn.addEventListener('click', () => this.findSimilarWords());
        }

        // Cosine distance button
        const calculateCosineBtn = document.getElementById('calculate-cosine-btn');
        if (calculateCosineBtn) {
            calculateCosineBtn.addEventListener('click', () => this.calculateCosineDistance());
        }

        // Analogy example buttons
        document.querySelectorAll('.example-btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                const analogy = e.target.dataset.analogy.split(',');
                this.solveAnalogy(analogy[0], analogy[1], analogy[2]);
            });
        });

        // Custom analogy button
        const solveAnalogyBtn = document.getElementById('solve-analogy-btn');
        if (solveAnalogyBtn) {
            solveAnalogyBtn.addEventListener('click', () => {
                const a = document.getElementById('analogy-a').value.trim();
                const b = document.getElementById('analogy-b').value.trim();
                const c = document.getElementById('analogy-c').value.trim();
                if (a && b && c) {
                    this.solveAnalogy(a, b, c);
                }
            });
        }
    }

    handleMouseMove(e) {
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        if (this.isDragging) {
            // Pan the canvas
            this.offsetX += mouseX - this.dragStart.x;
            this.offsetY += mouseY - this.dragStart.y;
            this.dragStart = { x: mouseX, y: mouseY };
        } else {
            // Update cursor position and find hovered word
            const worldPos = this.screenToWorld(mouseX, mouseY);
            this.cursorPos = worldPos;

            this.hoveredWord = this.findNearestWord(worldPos.x, worldPos.y);

            // Update hover info
            const hoverInfo = document.getElementById('hover-info');
            if (this.hoveredWord) {
                hoverInfo.textContent = this.hoveredWord.word;
                hoverInfo.style.left = `${mouseX + 10}px`;
                hoverInfo.style.top = `${mouseY + 10}px`;
                hoverInfo.style.display = 'block';
            } else {
                hoverInfo.style.display = 'none';
            }

            // Update nearest words
            this.updateNearestWords(worldPos.x, worldPos.y);
        }
    }

    handleMouseDown(e) {
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        if (e.button === 0) { // Left click
            const worldPos = this.screenToWorld(mouseX, mouseY);
            const clickedWord = this.findNearestWord(worldPos.x, worldPos.y, 0.1);

            if (clickedWord) {
                // Toggle selection
                if (this.selectedWords.has(clickedWord.word)) {
                    this.selectedWords.delete(clickedWord.word);
                } else {
                    this.selectedWords.add(clickedWord.word);
                }
            } else {
                // Start dragging
                this.isDragging = true;
                this.dragStart = { x: mouseX, y: mouseY };
                this.canvas.style.cursor = 'grabbing';
            }
        }
    }

    handleMouseUp(e) {
        this.isDragging = false;
        this.canvas.style.cursor = 'crosshair';
    }

    handleWheel(e) {
        e.preventDefault();
        const rect = this.canvas.getBoundingClientRect();
        const mouseX = e.clientX - rect.left;
        const mouseY = e.clientY - rect.top;

        const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
        const oldScale = this.scale;
        this.scale *= zoomFactor;

        // Zoom towards mouse position
        this.offsetX = mouseX - (mouseX - this.offsetX) * (this.scale / oldScale);
        this.offsetY = mouseY - (mouseY - this.offsetY) * (this.scale / oldScale);
    }

    screenToWorld(screenX, screenY) {
        return {
            x: (screenX - this.offsetX) / this.scale,
            y: (screenY - this.offsetY) / this.scale
        };
    }

    worldToScreen(worldX, worldY) {
        return {
            x: worldX * this.scale + this.offsetX,
            y: worldY * this.scale + this.offsetY
        };
    }

    findNearestWord(x, y, maxDist = 0.3) {
        let nearest = null;
        let minDist = maxDist;

        for (const word of this.words) {
            const dist = Math.sqrt((word.x - x) ** 2 + (word.y - y) ** 2);
            if (dist < minDist) {
                minDist = dist;
                nearest = word;
            }
        }

        return nearest;
    }

    async updateNearestWords(x, y) {
        try {
            const response = await fetch('/api/nearest', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ x, y, top_k: 10 })
            });

            const data = await response.json();
            this.nearestWords = data.nearest_words;
            this.displayNearestWords();
        } catch (error) {
            console.error('Error fetching nearest words:', error);
        }
    }

    displayNearestWords() {
        const container = document.getElementById('nearest-words-list');
        container.innerHTML = '';

        this.nearestWords.forEach(({ word, distance }) => {
            const item = document.createElement('div');
            item.className = 'word-item';
            item.innerHTML = `
                <span class="word-text">${word}</span>
                <span class="word-distance">${distance.toFixed(3)}</span>
            `;
            item.addEventListener('click', () => {
                this.focusOnWord(word);
            });
            container.appendChild(item);
        });
    }

    focusOnWord(word) {
        const wordData = this.words.find(w => w.word === word);
        if (wordData) {
            this.offsetX = this.canvas.width / 2 - wordData.x * this.scale;
            this.offsetY = this.canvas.height / 2 - wordData.y * this.scale;
            this.selectedWords.clear();
            this.selectedWords.add(word);
        }
    }

    async calculateOperation() {
        const word1 = document.getElementById('word1').value.trim();
        const word2 = document.getElementById('word2').value.trim();
        const operation = document.getElementById('operation').value;

        if (!word1 || !word2) {
            alert('Please enter both words');
            return;
        }

        try {
            const endpoint = operation === 'add' ? '/api/add' : '/api/subtract';
            const response = await fetch(endpoint, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ word1, word2 })
            });

            const data = await response.json();
            if (data.error) {
                alert(data.error);
                return;
            }

            this.operationResult = data;
            this.displayOperationResult();

            // Focus on result
            const [x, y] = data.result_vector;
            this.offsetX = this.canvas.width / 2 - x * this.scale;
            this.offsetY = this.canvas.height / 2 - y * this.scale;
        } catch (error) {
            console.error('Error calculating operation:', error);
            alert('Error performing operation');
        }
    }

    displayOperationResult() {
        const panel = document.getElementById('operation-result-panel');
        const container = document.getElementById('operation-result');

        panel.style.display = 'block';

        let html = `<div class="result-operation">${this.operationResult.operation}</div>`;
        html += '<div class="result-words">';

        this.operationResult.nearest_words.forEach(({ word, distance }) => {
            html += `
                <div class="word-item">
                    <span class="word-text">${word}</span>
                    <span class="word-distance">${distance.toFixed(3)}</span>
                </div>
            `;
        });

        html += '</div>';
        container.innerHTML = html;
    }

    async searchWords(query) {
        if (query.length < 2) {
            return;
        }

        try {
            const response = await fetch(`/api/search/${encodeURIComponent(query)}`);
            const results = await response.json();

            if (results.length > 0) {
                // Focus on first result
                const first = results[0];
                const wordData = this.words.find(w => w.word === first.word);
                if (wordData) {
                    this.focusOnWord(first.word);
                }
            }
        } catch (error) {
            console.error('Error searching words:', error);
        }
    }

    async updateSuggestions(query) {
        // This is handled by the datalist, but we could add more sophisticated suggestions here
    }

    draw() {
        const ctx = this.ctx;
        const width = this.canvas.width;
        const height = this.canvas.height;

        // Clear canvas
        ctx.fillStyle = '#fafafa';
        ctx.fillRect(0, 0, width, height);

        // Draw grid
        this.drawGrid();

        // Draw axes
        this.drawAxes();

        // Draw operation result vector
        if (this.operationResult) {
            const [x, y] = this.operationResult.result_vector;
            const screen = this.worldToScreen(x, y);

            ctx.beginPath();
            ctx.arc(screen.x, screen.y, 8, 0, Math.PI * 2);
            ctx.fillStyle = '#ff4444';
            ctx.fill();
            ctx.strokeStyle = '#cc0000';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Draw cursor position marker
        if (this.cursorPos) {
            const screen = this.worldToScreen(this.cursorPos.x, this.cursorPos.y);
            ctx.beginPath();
            ctx.arc(screen.x, screen.y, 5, 0, Math.PI * 2);
            ctx.fillStyle = 'rgba(102, 126, 234, 0.3)';
            ctx.fill();
            ctx.strokeStyle = '#667eea';
            ctx.lineWidth = 2;
            ctx.stroke();
        }

        // Draw words
        for (const word of this.words) {
            const screen = this.worldToScreen(word.x, word.y);

            // Skip if off-screen
            if (screen.x < -50 || screen.x > width + 50 || screen.y < -50 || screen.y > height + 50) {
                continue;
            }

            const isSelected = this.selectedWords.has(word.word);
            const isHovered = this.hoveredWord && this.hoveredWord.word === word.word;
            const isNearby = this.nearestWords.some(nw => nw.word === word.word);

            // Draw point
            ctx.beginPath();
            ctx.arc(screen.x, screen.y, isSelected ? 6 : 3, 0, Math.PI * 2);

            if (isSelected) {
                ctx.fillStyle = '#667eea';
            } else if (isHovered) {
                ctx.fillStyle = '#764ba2';
            } else if (isNearby) {
                ctx.fillStyle = '#ff9800';
            } else {
                ctx.fillStyle = '#999';
            }

            ctx.fill();

            // Draw label for selected, hovered, or nearby words
            if (isSelected || isHovered || isNearby) {
                ctx.font = isSelected ? 'bold 14px sans-serif' : '12px sans-serif';
                ctx.fillStyle = '#333';
                ctx.textAlign = 'center';
                ctx.fillText(word.word, screen.x, screen.y - 10);
            }
        }
    }

    drawGrid() {
        const ctx = this.ctx;
        const width = this.canvas.width;
        const height = this.canvas.height;

        ctx.strokeStyle = '#e0e0e0';
        ctx.lineWidth = 1;

        const gridSize = 1;
        const startX = Math.floor((0 - this.offsetX) / this.scale / gridSize) * gridSize;
        const startY = Math.floor((0 - this.offsetY) / this.scale / gridSize) * gridSize;
        const endX = Math.ceil((width - this.offsetX) / this.scale / gridSize) * gridSize;
        const endY = Math.ceil((height - this.offsetY) / this.scale / gridSize) * gridSize;

        for (let x = startX; x <= endX; x += gridSize) {
            const screen = this.worldToScreen(x, 0);
            ctx.beginPath();
            ctx.moveTo(screen.x, 0);
            ctx.lineTo(screen.x, height);
            ctx.stroke();
        }

        for (let y = startY; y <= endY; y += gridSize) {
            const screen = this.worldToScreen(0, y);
            ctx.beginPath();
            ctx.moveTo(0, screen.y);
            ctx.lineTo(width, screen.y);
            ctx.stroke();
        }
    }

    drawAxes() {
        const ctx = this.ctx;
        const width = this.canvas.width;
        const height = this.canvas.height;

        ctx.strokeStyle = '#667eea';
        ctx.lineWidth = 2;

        // X-axis
        const xAxis = this.worldToScreen(0, 0);
        ctx.beginPath();
        ctx.moveTo(0, xAxis.y);
        ctx.lineTo(width, xAxis.y);
        ctx.stroke();

        // Y-axis
        ctx.beginPath();
        ctx.moveTo(xAxis.x, 0);
        ctx.lineTo(xAxis.x, height);
        ctx.stroke();
    }

    animate() {
        this.draw();
        requestAnimationFrame(() => this.animate());
    }

    // New methods for educational features

    async findSimilarWords() {
        const input = document.getElementById('similar-word-input');
        const word = input.value.trim();
        const resultsBox = document.getElementById('similar-results');

        if (!word) {
            resultsBox.innerHTML = '<p style="color: #999; font-style: italic;">Введите слово</p>';
            return;
        }

        resultsBox.innerHTML = '<p class="loading">Поиск похожих слов...</p>';

        try {
            const response = await fetch(`/api/similar/${encodeURIComponent(word)}?top_k=5`);
            const data = await response.json();

            if (data.error) {
                resultsBox.innerHTML = `<p style="color: #ff4444;">${data.error}</p>`;
                return;
            }

            // Display results
            let html = `<div style="margin-bottom: 10px;"><strong>Похожие на "${data.word}":</strong></div>`;

            data.similar_words.forEach(({ word: simWord, similarity, x, y }) => {
                html += `
                    <div class="result-item" onclick="window.viz.focusOnWord('${simWord}')">
                        <span class="result-word">${simWord}</span>
                        <span class="result-score">Сходство: ${similarity.toFixed(3)}</span>
                    </div>
                `;
            });

            resultsBox.innerHTML = html;

            // Highlight similar words on canvas
            this.nearestWords = data.similar_words.map(w => ({ word: w.word, distance: 1 - w.similarity }));

            // Show in 3D visualization
            if (window.viz3d) {
                window.viz3d.showUserInputWords([word]);
                window.viz3d.showSimilarWords(data.similar_words);
            }

        } catch (error) {
            console.error('Error finding similar words:', error);
            resultsBox.innerHTML = '<p style="color: #ff4444;">Ошибка при поиске</p>';
        }
    }

    async calculateCosineDistance() {
        const word1 = document.getElementById('cosine-word1').value.trim();
        const word2 = document.getElementById('cosine-word2').value.trim();
        const resultsBox = document.getElementById('cosine-result');

        if (!word1 || !word2) {
            resultsBox.innerHTML = '<p style="color: #999; font-style: italic;">Введите оба слова</p>';
            return;
        }

        resultsBox.innerHTML = '<p class="loading">Вычисление...</p>';

        try {
            const response = await fetch('/api/cosine', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ word1, word2 })
            });

            const data = await response.json();

            if (data.error) {
                resultsBox.innerHTML = `<p style="color: #ff4444;">${data.error}</p>`;
                return;
            }

            const similarity = data.cosine_similarity;
            const distance = data.cosine_distance;
            const percentage = ((similarity + 1) / 2) * 100; // Normalize to 0-100%

            let html = `
                <div class="cosine-display">
                    <div class="cosine-label">${word1} ↔ ${word2}</div>
                    <div class="cosine-value">${similarity.toFixed(3)}</div>
                    <div class="cosine-label">Косинусное сходство</div>
                    <div class="cosine-bar">
                        <div class="cosine-bar-fill" style="width: ${percentage}%"></div>
                    </div>
                    <div style="margin-top: 10px; font-size: 12px; color: #666;">
                        Расстояние: ${distance.toFixed(3)}
                    </div>
                </div>
            `;

            resultsBox.innerHTML = html;

            // Highlight both words
            this.selectedWords.clear();
            this.selectedWords.add(word1);
            this.selectedWords.add(word2);

            // Show in 3D visualization
            if (window.viz3d) {
                window.viz3d.showUserInputWords([word1, word2]);
            }

        } catch (error) {
            console.error('Error calculating cosine distance:', error);
            resultsBox.innerHTML = '<p style="color: #ff4444;">Ошибка при вычислении</p>';
        }
    }

    async solveAnalogy(a, b, c) {
        const resultsBox = document.getElementById('analogy-result');

        resultsBox.innerHTML = '<p class="loading">Решение аналогии...</p>';

        try {
            const response = await fetch('/api/analogy', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ a, b, c, top_k: 5 })
            });

            const data = await response.json();

            if (data.error) {
                resultsBox.innerHTML = `<p style="color: #ff4444;">${data.error}</p>`;
                return;
            }

            // Display results
            let html = `
                <div style="margin-bottom: 10px;">
                    <strong>${data.query}</strong><br>
                    <span style="font-size: 12px; color: #666;">Формула: ${data.formula}</span>
                </div>
            `;

            data.results.forEach(({ word, similarity, x, y }, index) => {
                html += `
                    <div class="result-item" onclick="window.viz.focusOnWord('${word}')">
                        <span class="result-word">${index + 1}. ${word}</span>
                        <span class="result-score">${similarity.toFixed(3)}</span>
                    </div>
                `;
            });

            resultsBox.innerHTML = html;

            // Highlight results on canvas
            this.nearestWords = data.results.map(w => ({ word: w.word, distance: 1 - w.similarity }));

            // Focus on top result if available
            if (data.results.length > 0) {
                const topResult = data.results[0];
                this.focusOnWord(topResult.word);
            }

            // Show in 3D visualization
            if (window.viz3d) {
                window.viz3d.showUserInputWords([a, b, c]);
                window.viz3d.showAnalogyResults(data.results);
            }

        } catch (error) {
            console.error('Error solving analogy:', error);
            resultsBox.innerHTML = '<p style="color: #ff4444;">Ошибка при решении</p>';
        }
    }
}

// Initialize the visualization when the page loads
document.addEventListener('DOMContentLoaded', () => {
    window.viz = new WordVectorVisualization();
});
