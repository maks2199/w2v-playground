class WordVector3DVisualization {
    constructor() {
        this.container = document.getElementById('word-canvas-3d');
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.words = [];

        // Word groups for color coding
        this.userInputWords = new Set();
        this.synonymWords = new Set();
        this.analogyWords = new Set();

        // 3D objects
        this.wordPoints = new Map(); // word -> particle
        this.wordLabels = new Map(); // word -> label sprite

        this.init3D();
        this.setupEventListeners();
    }

    init3D() {
        // Create scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xfafafa);

        // Create camera
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
        this.camera.position.set(5, 5, 5);
        this.camera.lookAt(0, 0, 0);

        // Create renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.container.appendChild(this.renderer.domElement);

        // Add orbit controls
        this.controls = new THREE.OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.minDistance = 2;
        this.controls.maxDistance = 20;

        // Add lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.4);
        directionalLight.position.set(10, 10, 5);
        this.scene.add(directionalLight);

        // Add axes helper
        const axesHelper = new THREE.AxesHelper(5);
        this.scene.add(axesHelper);

        // Add grid
        const gridHelper = new THREE.GridHelper(10, 10, 0x667eea, 0xe0e0e0);
        this.scene.add(gridHelper);

        // Handle window resize
        window.addEventListener('resize', () => this.onWindowResize());

        // Start animation loop
        this.animate();

        // Load words
        this.loadWords();
    }

    async loadWords() {
        try {
            const response = await fetch('/api/words');
            this.words = await response.json();
            console.log(`Loaded ${this.words.length} words for 3D visualization`);

            // Create base particles for all words (small gray dots)
            this.createBaseParticles();
        } catch (error) {
            console.error('Error loading words for 3D:', error);
        }
    }

    createBaseParticles() {
        // Create geometry for all words
        const geometry = new THREE.BufferGeometry();
        const positions = [];
        const colors = [];

        this.words.forEach(word => {
            positions.push(word.x3d, word.y3d, word.z3d);

            // Default color (light gray)
            colors.push(0.7, 0.7, 0.7);
        });

        geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

        const material = new THREE.PointsMaterial({
            size: 0.05,
            vertexColors: true,
            transparent: true,
            opacity: 0.6
        });

        const points = new THREE.Points(geometry, material);
        this.scene.add(points);
        this.basePoints = points;
    }

    highlightWords(words, type) {
        // Remove previous highlights of this type
        switch(type) {
            case 'user-input':
                this.userInputWords.clear();
                break;
            case 'synonyms':
                this.synonymWords.clear();
                break;
            case 'analogies':
                this.analogyWords.clear();
                break;
        }

        // Remove existing highlighted points and labels
        this.scene.children.filter(child =>
            child.userData && child.userData.type === type
        ).forEach(child => {
            this.scene.remove(child);
        });

        // Add new words to the appropriate set
        const wordSet = type === 'user-input' ? this.userInputWords :
                       type === 'synonyms' ? this.synonymWords :
                       this.analogyWords;

        words.forEach(wordData => {
            wordSet.add(wordData.word);
            this.createHighlightedPoint(wordData, type);
        });
    }

    createHighlightedPoint(wordData, type) {
        // Color based on type
        const colors = {
            'user-input': 0x00bcd4,  // Cyan
            'synonyms': 0x4caf50,     // Green
            'analogies': 0xff9800      // Orange
        };

        const color = colors[type] || 0x667eea;

        // Create particle
        const geometry = new THREE.SphereGeometry(0.08, 16, 16);
        const material = new THREE.MeshPhongMaterial({
            color: color,
            emissive: color,
            emissiveIntensity: 0.3
        });

        const sphere = new THREE.Mesh(geometry, material);
        sphere.position.set(wordData.x3d, wordData.y3d, wordData.z3d);
        sphere.userData = { type, word: wordData.word };
        this.scene.add(sphere);

        // Create label
        const label = this.createTextSprite(wordData.word, color);
        label.position.set(wordData.x3d, wordData.y3d + 0.15, wordData.z3d);
        label.userData = { type, word: wordData.word };
        this.scene.add(label);
    }

    createTextSprite(text, color) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = 256;
        canvas.height = 64;

        context.font = 'Bold 32px Arial';
        context.fillStyle = `#${color.toString(16).padStart(6, '0')}`;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText(text, 128, 32);

        const texture = new THREE.CanvasTexture(canvas);
        const spriteMaterial = new THREE.SpriteMaterial({
            map: texture,
            transparent: true
        });

        const sprite = new THREE.Sprite(spriteMaterial);
        sprite.scale.set(0.8, 0.2, 1);

        return sprite;
    }

    setupEventListeners() {
        // Reset camera button
        document.getElementById('reset-3d-camera')?.addEventListener('click', () => {
            this.camera.position.set(5, 5, 5);
            this.camera.lookAt(0, 0, 0);
            this.controls.reset();
        });
    }

    onWindowResize() {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();

        this.renderer.setSize(width, height);
    }

    animate() {
        requestAnimationFrame(() => this.animate());

        this.controls.update();
        this.renderer.render(this.scene, this.camera);
    }

    // Public methods to highlight words from main app
    showSimilarWords(words) {
        const wordDataList = words.map(w => ({
            word: w.word,
            x3d: w.x3d,
            y3d: w.y3d,
            z3d: w.z3d
        }));
        this.highlightWords(wordDataList, 'synonyms');
    }

    showAnalogyResults(words) {
        const wordDataList = words.map(w => ({
            word: w.word,
            x3d: w.x3d,
            y3d: w.y3d,
            z3d: w.z3d
        }));
        this.highlightWords(wordDataList, 'analogies');
    }

    showUserInputWords(words) {
        // Get word data from the main words array
        const wordDataList = [];
        words.forEach(word => {
            const found = this.words.find(w => w.word === word);
            if (found) {
                wordDataList.push({
                    word: found.word,
                    x3d: found.x3d,
                    y3d: found.y3d,
                    z3d: found.z3d
                });
            }
        });
        this.highlightWords(wordDataList, 'user-input');
    }

    clearHighlights() {
        this.userInputWords.clear();
        this.synonymWords.clear();
        this.analogyWords.clear();

        // Remove all highlighted objects
        this.scene.children = this.scene.children.filter(child =>
            !child.userData || !child.userData.type
        );
    }
}

// Initialize 3D visualization when page loads
document.addEventListener('DOMContentLoaded', () => {
    window.viz3d = new WordVector3DVisualization();
});
