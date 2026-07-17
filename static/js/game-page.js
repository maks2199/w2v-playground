// Game Page Module
import { Viz3D } from './viz3d.js';
import * as THREE from 'three';

class WordGame {
    constructor() {
        this.viz = new Viz3D('canvas-3d');
        this.gameState = {
            isActive: false,
            startWord: null,
            targetWord: null,
            currentWord: null,
            path: [], // Array of {word, coords, operation}
            steps: 0,
            currentSimilarity: 0,
            victoryThreshold: 0.8,
            purityScores: [] // Track operation_similarity for each step
        };

        this.setupEventListeners();
        this.setupClearButton();
        this.setupTutorial();
        this.setupErrorModal();
        this.setupHistoryPanel();
        this.loadRandomWords();
        this.pathLines = []; // Store line objects for visualization
    }

    setupErrorModal() {
        const modal = document.getElementById('error-modal');
        const closeBtn = document.getElementById('error-close-btn');

        // Close modal on button click
        closeBtn.addEventListener('click', () => {
            this.closeErrorModal();
        });

        // Close modal on clicking outside the content
        modal.addEventListener('click', (e) => {
            if (e.target === modal) {
                this.closeErrorModal();
            }
        });

        // Close modal on ESC key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && modal.classList.contains('active')) {
                this.closeErrorModal();
            }
        });
    }

    showErrorModal(title, message, isAntiCheat = false) {
        const modal = document.getElementById('error-modal');
        const titleEl = document.getElementById('error-title');
        const messageEl = document.getElementById('error-message');

        titleEl.textContent = title;
        messageEl.textContent = message;

        // Add special styling for anti-cheat errors
        if (isAntiCheat) {
            modal.classList.add('anti-cheat');
        } else {
            modal.classList.remove('anti-cheat');
        }

        modal.classList.add('active');
    }

    closeErrorModal() {
        const modal = document.getElementById('error-modal');
        modal.classList.remove('active');
    }

    setupClearButton() {
        const clearBtn = document.getElementById('clear-all-words-btn');
        if (clearBtn) {
            clearBtn.addEventListener('click', () => {
                if (confirm('Очистить все слова из 3D пространства? Это сбросит текущую игру.')) {
                    this.resetGame();
                }
            });
        }
    }

    setupHistoryPanel() {
        const toggleBtn = document.getElementById('history-toggle-btn');
        const closeBtn = document.getElementById('history-close-btn');
        const panel = document.getElementById('history-panel');

        toggleBtn.addEventListener('click', () => {
            panel.classList.add('active');
        });

        closeBtn.addEventListener('click', () => {
            panel.classList.remove('active');
        });

        // Close on clicking outside
        document.addEventListener('click', (e) => {
            if (panel.classList.contains('active') &&
                !panel.contains(e.target) &&
                !toggleBtn.contains(e.target)) {
                panel.classList.remove('active');
            }
        });

        // Close on ESC
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && panel.classList.contains('active')) {
                panel.classList.remove('active');
            }
        });
    }

    setupTutorial() {
        const tutorialOverlay = document.getElementById('tutorial-overlay');
        const startTutorialBtn = document.getElementById('start-tutorial-btn');

        // Close tutorial on button click
        startTutorialBtn.addEventListener('click', () => {
            this.closeTutorial();
        });

        // Close tutorial on clicking outside the content
        tutorialOverlay.addEventListener('click', (e) => {
            if (e.target === tutorialOverlay) {
                this.closeTutorial();
            }
        });

        // Close tutorial on ESC key
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && tutorialOverlay.classList.contains('active')) {
                this.closeTutorial();
            }
        });
    }

    closeTutorial() {
        const tutorialOverlay = document.getElementById('tutorial-overlay');
        tutorialOverlay.classList.remove('active');
    }

    async loadRandomWords() {
        try {
            const response = await fetch('/api/game/random_words');
            if (!response.ok) {
                throw new Error('Failed to get random words');
            }

            const data = await response.json();

            // Set random words in inputs
            document.getElementById('start-word').value = data.start_word;
            document.getElementById('target-word').value = data.target_word;

            console.log('Random words loaded:', data);
        } catch (error) {
            console.error('Error loading random words:', error);
            // If fails, just leave inputs empty for user to fill
        }
    }

    setupEventListeners() {
        // Start game button
        document.getElementById('start-game-btn').addEventListener('click', () => this.initGame());

        // Random words button
        document.getElementById('random-words-btn').addEventListener('click', () => this.loadRandomWords());

        // Operation buttons
        document.getElementById('add-btn').addEventListener('click', () => this.performOperation('+'));
        document.getElementById('subtract-btn').addEventListener('click', () => this.performOperation('-'));

        // Enter key on word input
        document.getElementById('word-input').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                // Don't perform operation automatically, just focus add button
                document.getElementById('add-btn').focus();
            }
        });

        // Reset button
        document.getElementById('reset-btn').addEventListener('click', () => this.resetGame());

        // New game button (in victory section)
        document.getElementById('new-game-btn').addEventListener('click', () => this.resetGame());

        // Enter key on setup inputs
        document.getElementById('start-word').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                document.getElementById('target-word').focus();
            }
        });

        document.getElementById('target-word').addEventListener('keypress', (e) => {
            if (e.key === 'Enter') {
                this.initGame();
            }
        });
    }

    async initGame() {
        const startWord = document.getElementById('start-word').value.trim().toLowerCase();
        const targetWord = document.getElementById('target-word').value.trim().toLowerCase();

        if (!startWord || !targetWord) {
            this.showErrorModal('⚗️ Неполные данные', 'Пожалуйста, введите оба слова для начала трансмутации');
            return;
        }

        if (startWord === targetWord) {
            this.showErrorModal('⚗️ Некорректная задача', 'Начальное и целевое слова должны быть разными');
            return;
        }

        try {
            const response = await fetch('/api/game/init', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ start: startWord, target: targetWord })
            });

            if (!response.ok) {
                const error = await response.json();
                this.showErrorModal('⚗️ Ошибка инициализации', error.error);
                return;
            }

            const data = await response.json();

            // Initialize game state
            this.gameState.isActive = true;
            this.gameState.startWord = data.start_word;
            this.gameState.targetWord = data.target_word;
            this.gameState.currentWord = data.start_word;
            this.gameState.currentSimilarity = data.initial_similarity;
            this.gameState.steps = 0;
            this.gameState.purityScores = [];
            this.gameState.path = [{
                word: data.start_word,
                coords: data.start_coords,
                operation: 'start'
            }];

            // Clear visualization
            this.viz.clearAll();
            this.clearPathLines();

            // Add start and target words to visualization
            this.viz.addWords([
                { word: data.start_word, ...data.start_coords },
                { word: data.target_word, ...data.target_coords }
            ]);

            // Highlight current word (start word) and target word
            this.viz.highlightCurrentWord(data.start_word);
            this.viz.highlightTargetWord(data.target_word);

            // Update UI
            this.showGameUI();
            this.updateStatus();

            console.log('Game initialized:', data);

        } catch (error) {
            console.error('Error initializing game:', error);
            this.showErrorModal('⚗️ Ошибка', 'Ошибка при инициализации игры. Проверьте подключение к серверу.');
        }
    }

    showGameUI() {
        // Hide setup panel
        document.getElementById('setup-panel').style.display = 'none';

        // Show game HUD elements
        document.getElementById('hud-status').style.display = 'block';
        document.getElementById('control-panel').style.display = 'flex';
        document.getElementById('history-toggle-btn').style.display = 'flex';

        // Hide overlays
        document.getElementById('checkpoint-overlay').classList.remove('active');
        document.getElementById('victory-overlay').classList.remove('active');

        // Focus on word input
        document.getElementById('word-input').focus();
    }

    updateStatus() {
        document.getElementById('current-word-display').textContent = this.gameState.currentWord;
        document.getElementById('target-word-display').textContent = this.gameState.targetWord;
        document.getElementById('steps-display').textContent = this.gameState.steps;

        const similarity = this.gameState.currentSimilarity;
        const simDisplay = document.getElementById('similarity-display');
        simDisplay.textContent = similarity.toFixed(3);

        // Color code similarity
        if (similarity >= 0.8) {
            simDisplay.style.color = '#10b981'; // Green
        } else if (similarity >= 0.6) {
            simDisplay.style.color = '#f59e0b'; // Orange
        } else {
            simDisplay.style.color = '#ef4444'; // Red
        }

        // Update progress bar
        const progress = Math.min(100, (similarity / this.gameState.victoryThreshold) * 100);
        document.getElementById('progress-bar').style.width = `${progress}%`;
        document.getElementById('progress-text').textContent = `${Math.round(progress)}%`;

        // Update purity score (average of all operation similarities)
        const purityDisplay = document.getElementById('purity-display');
        if (this.gameState.purityScores.length > 0) {
            const avgPurity = this.gameState.purityScores.reduce((a, b) => a + b, 0) / this.gameState.purityScores.length;
            purityDisplay.textContent = avgPurity.toFixed(3);

            // Color code purity
            if (avgPurity >= 0.7) {
                purityDisplay.style.color = '#10b981'; // Green - Master
            } else if (avgPurity >= 0.5) {
                purityDisplay.style.color = '#3b82f6'; // Blue - Expert
            } else if (avgPurity >= 0.3) {
                purityDisplay.style.color = '#f59e0b'; // Orange - Apprentice
            } else {
                purityDisplay.style.color = '#ef4444'; // Red - Novice
            }
        } else {
            purityDisplay.textContent = '-';
        }

        // Update path history
        this.updatePathHistory();
    }

    updatePathHistory() {
        const pathList = document.getElementById('path-list');
        pathList.innerHTML = '';

        this.gameState.path.forEach((step, index) => {
            const pathItem = document.createElement('div');
            pathItem.className = 'path-item';

            if (index === 0) {
                pathItem.innerHTML = `<strong>🏁 ${step.word}</strong> (старт)`;
            } else {
                pathItem.innerHTML = `<strong>${index}.</strong> ${step.operation} → <strong>${step.word}</strong>`;
            }

            if (index === this.gameState.path.length - 1) {
                pathItem.classList.add('current');
            }

            pathList.appendChild(pathItem);
        });
    }

    async performOperation(operationType) {
        if (!this.gameState.isActive) {
            this.showErrorModal('⚗️ Игра не начата', 'Сначала начните игру, чтобы совершать трансмутации');
            return;
        }

        const operationWord = document.getElementById('word-input').value.trim().toLowerCase();

        if (!operationWord) {
            this.showErrorModal('⚗️ Пустой реагент', 'Введите слово-элемент для алхимической реакции');
            return;
        }

        try {
            const response = await fetch('/api/game/step', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    current: this.gameState.currentWord,
                    operation_word: operationWord,
                    operation_type: operationType,
                    target: this.gameState.targetWord
                })
            });

            if (!response.ok) {
                const error = await response.json();

                // Special handling for "too similar to target" error
                if (error.type === 'too_similar') {
                    const message = `${error.error}\n\n💡 Попробуйте использовать менее очевидное слово для более интересной игры!`;
                    this.showErrorModal('⚠️ Античит активирован!', message, true);
                } else {
                    this.showErrorModal('⚗️ Ошибка', error.error);
                }
                return;
            }

            const data = await response.json();
            console.log('Step result:', data);

            // Store operation info for when checkpoint is selected
            this.pendingOperation = {
                type: operationType,
                word: operationWord,
                checkpoints: data.checkpoints
            };

            // Show checkpoint selection
            this.showCheckpoints(data.checkpoints, operationType, operationWord);

        } catch (error) {
            console.error('Error performing operation:', error);
            this.showErrorModal('⚗️ Ошибка', 'Ошибка при выполнении алхимической реакции. Проверьте подключение к серверу.');
        }
    }

    showCheckpoints(checkpoints, operationType, operationWord) {
        const checkpointOverlay = document.getElementById('checkpoint-overlay');
        const checkpointOptions = document.getElementById('checkpoint-options');

        checkpointOptions.innerHTML = '';

        checkpoints.forEach((checkpoint, index) => {
            const option = document.createElement('div');
            option.className = 'checkpoint-option';

            const targetSim = checkpoint.target_similarity;
            const opSim = checkpoint.operation_similarity;
            const simClass = targetSim >= 0.8 ? 'excellent' : targetSim >= 0.6 ? 'good' : 'fair';

            // Determine progress indicator
            let progressIcon = '';
            let progressText = '';
            if (targetSim >= 0.8) {
                progressIcon = '🎯';
                progressText = 'ПОБЕДА!';
            } else if (targetSim >= this.gameState.currentSimilarity) {
                progressIcon = '✅';
                progressText = 'Ближе к цели';
            } else {
                progressIcon = '⚠️';
                progressText = 'Дальше от цели';
            }

            option.innerHTML = `
                <div class="checkpoint-header">
                    <strong>${index + 1}. ${checkpoint.word}</strong>
                    <span class="similarity-badge ${simClass}" title="Сходство с целевым словом '${this.gameState.targetWord}'">${targetSim.toFixed(3)}</span>
                </div>
                <div class="checkpoint-metrics">
                    <div class="metric" data-tooltip="Насколько это слово близко к цели. 1.0 = идентично, 0.8+ = победа!">
                        <span class="metric-label">🎯 До цели:</span>
                        <span class="metric-value">${targetSim.toFixed(3)}</span>
                        <span class="metric-note">${progressIcon} ${progressText}</span>
                    </div>
                    <div class="metric" data-tooltip="Чистота алхимической реакции '${this.gameState.currentWord} ${operationType} ${operationWord}'">
                        <span class="metric-label">🧮 Сила реакции:</span>
                        <span class="metric-value">${opSim.toFixed(3)}</span>
                    </div>
                </div>
            `;

            option.addEventListener('click', () => {
                this.selectCheckpoint(checkpoint, operationType, operationWord);
            });

            checkpointOptions.appendChild(option);
        });

        checkpointOverlay.classList.add('active');

        // Add checkpoint words to visualization
        checkpoints.forEach(cp => {
            this.viz.addWords([{
                word: cp.word,
                x3d: cp.x3d,
                y3d: cp.y3d,
                z3d: cp.z3d
            }]);
        });
    }

    async selectCheckpoint(checkpoint, operationType, operationWord) {
        // Update game state
        this.gameState.currentWord = checkpoint.word;
        this.gameState.currentSimilarity = checkpoint.target_similarity;
        this.gameState.steps++;

        // Track purity (operation similarity) for this step
        this.gameState.purityScores.push(checkpoint.operation_similarity);

        const operationText = `${this.gameState.path[this.gameState.path.length - 1].word} ${operationType} ${operationWord}`;

        // Add to path
        this.gameState.path.push({
            word: checkpoint.word,
            coords: {
                x3d: checkpoint.x3d,
                y3d: checkpoint.y3d,
                z3d: checkpoint.z3d
            },
            operation: operationText
        });

        // Draw line from previous word to this checkpoint
        if (this.gameState.path.length >= 2) {
            const prevStep = this.gameState.path[this.gameState.path.length - 2];
            const currentStep = this.gameState.path[this.gameState.path.length - 1];

            this.drawPathLine(
                prevStep.coords.x3d, prevStep.coords.y3d, prevStep.coords.z3d,
                currentStep.coords.x3d, currentStep.coords.y3d, currentStep.coords.z3d
            );
        }

        // Clear input and close checkpoint overlay
        document.getElementById('word-input').value = '';
        document.getElementById('checkpoint-overlay').classList.remove('active');

        // Highlight new current word
        this.viz.highlightCurrentWord(checkpoint.word);

        // Update UI
        this.updateStatus();

        // Check victory
        if (checkpoint.target_similarity >= this.gameState.victoryThreshold) {
            this.showVictory();
        } else {
            // Focus back on input for next operation
            document.getElementById('word-input').focus();
        }
    }

    drawPathLine(x1, y1, z1, x2, y2, z2) {
        const start = new THREE.Vector3(x1, y1, z1);
        const end = new THREE.Vector3(x2, y2, z2);

        // Calculate direction and distance
        const direction = new THREE.Vector3().subVectors(end, start);
        const distance = direction.length();

        // Create a thick cylinder as the path line
        const geometry = new THREE.CylinderGeometry(0.03, 0.03, distance, 8);
        const material = new THREE.MeshBasicMaterial({
            color: 0xff6b00, // Bright orange color
            transparent: true,
            opacity: 0.9
        });

        const cylinder = new THREE.Mesh(geometry, material);

        // Position the cylinder at the midpoint
        const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
        cylinder.position.copy(midpoint);

        // Orient the cylinder to point from start to end
        cylinder.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            direction.normalize()
        );

        this.viz.scene.add(cylinder);
        this.pathLines.push(cylinder);

        // Add glowing spheres at connection points for extra visibility
        const sphereGeometry = new THREE.SphereGeometry(0.08, 16, 16);
        const sphereMaterial = new THREE.MeshBasicMaterial({
            color: 0xffaa00,
            transparent: true,
            opacity: 0.8
        });

        const startSphere = new THREE.Mesh(sphereGeometry, sphereMaterial);
        startSphere.position.copy(start);
        this.viz.scene.add(startSphere);
        this.pathLines.push(startSphere);

        const endSphere = new THREE.Mesh(sphereGeometry, sphereMaterial.clone());
        endSphere.position.copy(end);
        this.viz.scene.add(endSphere);
        this.pathLines.push(endSphere);

        // Add step number label at the end point
        const stepNumber = this.gameState.path.length;
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = 128;
        canvas.height = 128;

        context.fillStyle = '#ff6b00';
        context.font = 'Bold 64px Arial';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(stepNumber.toString(), 64, 64);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMaterial = new THREE.SpriteMaterial({
            map: texture,
            transparent: true
        });

        const sprite = new THREE.Sprite(spriteMaterial);
        sprite.position.copy(end);
        sprite.position.y += 0.3; // Position above the endpoint
        sprite.scale.set(0.5, 0.5, 1);

        this.viz.scene.add(sprite);
        this.pathLines.push(sprite);
    }

    clearPathLines() {
        this.pathLines.forEach(obj => {
            this.viz.scene.remove(obj);
            if (obj.geometry) {
                obj.geometry.dispose();
            }
            if (obj.material) {
                if (obj.material.map) {
                    obj.material.map.dispose();
                }
                obj.material.dispose();
            }
        });
        this.pathLines = [];
    }

    showVictory() {
        this.gameState.isActive = false;

        // Hide control panel, show victory overlay
        document.getElementById('control-panel').style.display = 'none';
        document.getElementById('victory-overlay').classList.add('active');

        document.getElementById('final-steps').textContent = this.gameState.steps;
        document.getElementById('final-similarity').textContent = this.gameState.currentSimilarity.toFixed(3);

        // Calculate and display average purity
        let avgPurity = 0;
        if (this.gameState.purityScores.length > 0) {
            avgPurity = this.gameState.purityScores.reduce((a, b) => a + b, 0) / this.gameState.purityScores.length;
        }
        document.getElementById('final-purity').textContent = avgPurity.toFixed(3);

        // Display mastery level
        const masteryDiv = document.getElementById('mastery-level');
        let masteryText = '';
        let masteryClass = '';

        if (avgPurity >= 0.7) {
            masteryText = '🏆 Мастер алхимии!';
            masteryClass = 'master';
        } else if (avgPurity >= 0.5) {
            masteryText = '🎓 Опытный алхимик';
            masteryClass = 'expert';
        } else if (avgPurity >= 0.3) {
            masteryText = '📚 Ученик';
            masteryClass = 'apprentice';
        } else {
            masteryText = '🧪 Начинающий алхимик';
            masteryClass = 'novice';
        }

        masteryDiv.textContent = masteryText;
        masteryDiv.className = `mastery-badge ${masteryClass}`;

        // Draw final VICTORY line to target if not already there
        if (this.gameState.currentWord !== this.gameState.targetWord) {
            const lastStep = this.gameState.path[this.gameState.path.length - 1];
            const targetIdx = this.viz.wordObjects.get(this.gameState.targetWord);

            if (targetIdx) {
                // Draw special green victory line
                this.drawVictoryLine(
                    lastStep.coords.x3d, lastStep.coords.y3d, lastStep.coords.z3d,
                    targetIdx.x, targetIdx.y, targetIdx.z
                );
            }
        }
    }

    drawVictoryLine(x1, y1, z1, x2, y2, z2) {
        const start = new THREE.Vector3(x1, y1, z1);
        const end = new THREE.Vector3(x2, y2, z2);

        const direction = new THREE.Vector3().subVectors(end, start);
        const distance = direction.length();

        // Create a thick GREEN cylinder for victory
        const geometry = new THREE.CylinderGeometry(0.04, 0.04, distance, 8);
        const material = new THREE.MeshBasicMaterial({
            color: 0x10b981, // Green color for victory
            transparent: true,
            opacity: 0.95
        });

        const cylinder = new THREE.Mesh(geometry, material);
        const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
        cylinder.position.copy(midpoint);
        cylinder.quaternion.setFromUnitVectors(
            new THREE.Vector3(0, 1, 0),
            direction.normalize()
        );

        this.viz.scene.add(cylinder);
        this.pathLines.push(cylinder);

        // Add victory stars at both ends
        const starGeometry = new THREE.SphereGeometry(0.12, 16, 16);
        const starMaterial = new THREE.MeshBasicMaterial({
            color: 0xffd700, // Gold color
            transparent: true,
            opacity: 0.9
        });

        const startStar = new THREE.Mesh(starGeometry, starMaterial);
        startStar.position.copy(start);
        this.viz.scene.add(startStar);
        this.pathLines.push(startStar);

        const endStar = new THREE.Mesh(starGeometry, starMaterial.clone());
        endStar.position.copy(end);
        this.viz.scene.add(endStar);
        this.pathLines.push(endStar);
    }

    resetGame() {
        // Reset game state
        this.gameState = {
            isActive: false,
            startWord: null,
            targetWord: null,
            currentWord: null,
            path: [],
            steps: 0,
            currentSimilarity: 0,
            victoryThreshold: 0.8,
            purityScores: []
        };

        // Clear visualization
        this.viz.clearAll();
        this.viz.clearCurrentWordHighlight();
        this.viz.clearTargetWordHighlight();
        this.clearPathLines();

        // Clear word input
        document.getElementById('word-input').value = '';

        // Load new random words
        this.loadRandomWords();

        // Hide all game UI elements
        document.getElementById('hud-status').style.display = 'none';
        document.getElementById('control-panel').style.display = 'none';
        document.getElementById('history-toggle-btn').style.display = 'none';
        document.getElementById('history-panel').classList.remove('active');
        document.getElementById('checkpoint-overlay').classList.remove('active');
        document.getElementById('victory-overlay').classList.remove('active');

        // Show setup panel
        document.getElementById('setup-panel').style.display = 'block';

        // Focus on start word input
        document.getElementById('start-word').focus();
    }
}

// Initialize game when page loads
document.addEventListener('DOMContentLoaded', () => {
    const game = new WordGame();
    console.log('Word Game initialized');
});
