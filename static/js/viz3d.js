// 3D Visualization Module using Three.js ES Modules
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class Viz3D {
    constructor(containerId) {
        this.container = document.getElementById(containerId);
        if (!this.container) {
            console.error(`Container ${containerId} not found`);
            return;
        }

        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.controls = null;
        this.raycaster = new THREE.Raycaster();
        this.mouse = new THREE.Vector2();

        // Word objects - only for user-queried words
        this.wordObjects = new Map(); // word -> {mesh, label, color, x, y, z}
        this.colorPalette = this.generateColorPalette(20);
        this.usedColors = new Map(); // word -> colorIndex

        // Hover state
        this.hoveredWord = null;
        this.hoverVector = null; // Arrow showing vector to hovered point

        // Sphere size
        this.sphereSize = 0.1;

        // Storage key for persistent words
        this.storageKey = 'word_vectors_persistent_words';

        this.init();
        this.setupHoverEvents();
        this.loadPersistentWords();
        this.animate();
    }

    generateColorPalette(count) {
        const colors = [];
        for (let i = 0; i < count; i++) {
            const hue = (i * 360 / count) % 360;
            const saturation = 70 + Math.random() * 20;
            const lightness = 50 + Math.random() * 10;
            colors.push(this.hslToHex(hue, saturation, lightness));
        }
        return colors;
    }

    hslToHex(h, s, l) {
        s /= 100;
        l /= 100;
        const k = n => (n + h / 30) % 12;
        const a = s * Math.min(l, 1 - l);
        const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
        const toHex = x => Math.round(255 * x).toString(16).padStart(2, '0');
        return parseInt(`0x${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`);
    }

    init() {
        // Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0xfafafa);

        // Camera
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        this.camera = new THREE.PerspectiveCamera(75, width / height, 0.1, 1000);
        this.camera.position.set(5, 5, 5);
        this.camera.lookAt(0, 0, 0);

        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.container.appendChild(this.renderer.domElement);

        // Controls
        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.05;
        this.controls.minDistance = 1;
        this.controls.maxDistance = 30;
        this.controls.zoomSpeed = 2.0;  // Faster zoom
        this.controls.panSpeed = 1.5;

        // Lights
        const ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
        this.scene.add(ambientLight);

        const directionalLight = new THREE.DirectionalLight(0xffffff, 0.4);
        directionalLight.position.set(10, 10, 5);
        this.scene.add(directionalLight);

        // Axes and grid - minimalist style
        const axesHelper = new THREE.AxesHelper(5);
        axesHelper.material.linewidth = 1;
        this.scene.add(axesHelper);

        const gridHelper = new THREE.GridHelper(10, 10, 0x999999, 0xdddddd);
        this.scene.add(gridHelper);


        // Handle resize
        window.addEventListener('resize', () => this.onWindowResize());
    }

    setupHoverEvents() {
        this.container.addEventListener('mousemove', (event) => {
            const rect = this.renderer.domElement.getBoundingClientRect();
            this.mouse.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
            this.mouse.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;

            this.checkHover();
        });
    }

    checkHover() {
        this.raycaster.setFromCamera(this.mouse, this.camera);

        // Get all meshes
        const meshes = Array.from(this.wordObjects.values()).map(obj => obj.mesh);
        const intersects = this.raycaster.intersectObjects(meshes);

        if (intersects.length > 0) {
            const intersectedMesh = intersects[0].object;

            // Find word for this mesh
            let foundWord = null;
            for (const [word, obj] of this.wordObjects.entries()) {
                if (obj.mesh === intersectedMesh) {
                    foundWord = word;
                    break;
                }
            }

            if (foundWord && foundWord !== this.hoveredWord) {
                this.setHoveredWord(foundWord);
            }
        } else {
            if (this.hoveredWord) {
                this.clearHoveredWord();
            }
        }
    }

    setHoveredWord(word) {
        this.clearHoveredWord();
        this.hoveredWord = word;

        const obj = this.wordObjects.get(word);
        if (obj) {
            // Temporarily replace label with black one for better visibility
            const darkColor = 0x000000;  // Black
            const newLabel = this.createTextSprite(word, darkColor);
            newLabel.position.set(obj.x, obj.y + 0.2, obj.z);
            newLabel.visible = true;
            this.scene.remove(obj.label);
            this.scene.add(newLabel);

            // Store old label to restore later
            obj.oldLabel = obj.label;
            obj.label = newLabel;

            // Create vector arrow from origin to the word point
            const origin = new THREE.Vector3(0, 0, 0);
            const direction = new THREE.Vector3(obj.x, obj.y, obj.z);
            const length = direction.length();
            direction.normalize();

            // Create arrow with semi-transparent appearance
            this.hoverVector = new THREE.ArrowHelper(
                direction,
                origin,
                length,
                0xff6b6b, // Red color for visibility
                length * 0.15, // Head length (15% of arrow length)
                length * 0.1   // Head width (10% of arrow length)
            );

            // Make the arrow semi-transparent
            this.hoverVector.line.material.opacity = 0.6;
            this.hoverVector.line.material.transparent = true;
            this.hoverVector.cone.material.opacity = 0.6;
            this.hoverVector.cone.material.transparent = true;

            this.scene.add(this.hoverVector);
        }
    }

    clearHoveredWord() {
        if (this.hoveredWord) {
            const obj = this.wordObjects.get(this.hoveredWord);
            if (obj && obj.oldLabel) {
                // Restore original colored label
                this.scene.remove(obj.label);
                obj.label = obj.oldLabel;
                obj.label.visible = true;  // Keep visible since it's highlighted
                this.scene.add(obj.label);  // Add the label back to the scene
                delete obj.oldLabel;
            }
            this.hoveredWord = null;
        }

        // Remove hover vector arrow
        if (this.hoverVector) {
            this.scene.remove(this.hoverVector);
            this.hoverVector.dispose();
            this.hoverVector = null;
        }
    }

    loadPersistentWords() {
        try {
            const stored = localStorage.getItem(this.storageKey);
            if (stored) {
                const wordsData = JSON.parse(stored);
                console.log(`Loading ${wordsData.length} persistent words from storage`);
                this.addWords(wordsData, false); // Don't save again
            }
        } catch (error) {
            console.error('Error loading persistent words:', error);
        }
    }

    savePersistentWords() {
        try {
            const wordsData = Array.from(this.wordObjects.entries()).map(([word, obj]) => ({
                word: word,
                x3d: obj.x,
                y3d: obj.y,
                z3d: obj.z
            }));
            localStorage.setItem(this.storageKey, JSON.stringify(wordsData));
        } catch (error) {
            console.error('Error saving persistent words:', error);
        }
    }

    addWords(wordsData, save = true) {
        // wordsData is array of {word, x, y, z} or {word, x3d, y3d, z3d}
        wordsData.forEach(wordData => {
            const word = wordData.word;
            if (this.wordObjects.has(word)) return; // Already added

            const x = wordData.x3d || wordData.x;
            const y = wordData.y3d || wordData.y;
            const z = wordData.z3d || wordData.z;

            const color = this.assignColor(word);

            // Create sphere
            const geometry = new THREE.SphereGeometry(this.sphereSize, 16, 16);
            const material = new THREE.MeshPhongMaterial({
                color: color,
                emissive: color,
                emissiveIntensity: 0.3
            });
            const sphere = new THREE.Mesh(geometry, material);
            sphere.position.set(x, y, z);

            // Create label
            const label = this.createTextSprite(word, color);
            label.position.set(x, y + 0.2, z);
            label.visible = true;

            this.scene.add(sphere);
            this.scene.add(label);

            this.wordObjects.set(word, {
                mesh: sphere,
                label: label,
                color: color,
                x: x,
                y: y,
                z: z
            });
        });

        // Save to localStorage
        if (save) {
            this.savePersistentWords();
        }
    }

    assignColor(word) {
        if (!this.usedColors.has(word)) {
            const colorIndex = this.usedColors.size % this.colorPalette.length;
            this.usedColors.set(word, colorIndex);
        }
        return this.colorPalette[this.usedColors.get(word)];
    }

    clearAll() {
        // Remove all words from scene
        for (const [word, obj] of this.wordObjects.entries()) {
            this.scene.remove(obj.mesh);
            this.scene.remove(obj.label);
            obj.mesh.geometry.dispose();
            obj.mesh.material.dispose();
            if (obj.label.material.map) {
                obj.label.material.map.dispose();
            }
            obj.label.material.dispose();
        }
        this.wordObjects.clear();
        this.usedColors.clear();

        // Clear localStorage
        try {
            localStorage.removeItem(this.storageKey);
            console.log('Cleared all persistent words');
        } catch (error) {
            console.error('Error clearing persistent words:', error);
        }
    }

    createTextSprite(text, color) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        canvas.width = 512;
        canvas.height = 128;

        // Enable high-quality text rendering
        context.imageSmoothingEnabled = true;
        context.imageSmoothingQuality = 'high';

        // Use monospace font for scientific/mathematical aesthetic
        context.font = '600 48px "Courier New", Consolas, monospace';
        const hexColor = '#' + color.toString(16).padStart(6, '0');

        // Add subtle white background for better contrast
        context.fillStyle = 'rgba(255, 255, 255, 0.85)';
        const metrics = context.measureText(text);
        const textWidth = metrics.width;
        const padding = 16;
        context.fillRect(256 - textWidth/2 - padding, 64 - 30, textWidth + padding*2, 60);

        // Draw text with stroke for better visibility
        context.strokeStyle = 'rgba(255, 255, 255, 0.8)';
        context.lineWidth = 6;
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.strokeText(text, 256, 64);

        context.fillStyle = hexColor;
        context.fillText(text, 256, 64);

        const texture = new THREE.CanvasTexture(canvas);
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;

        const spriteMaterial = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            depthWrite: false
        });

        const sprite = new THREE.Sprite(spriteMaterial);
        sprite.scale.set(2, 0.5, 1);

        return sprite;
    }

    resetCamera() {
        this.camera.position.set(5, 5, 5);
        this.camera.lookAt(0, 0, 0);
        this.controls.reset();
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

        if (this.controls) {
            this.controls.update();
        }

        // Animate current word highlight (pulsing effect)
        if (this.currentWordHighlight) {
            this.currentWordHighlight.time += 0.05;
            const pulse = Math.sin(this.currentWordHighlight.time) * 0.5 + 0.5;

            // Pulse the ring size
            const scale = 1 + pulse * 0.3;
            this.currentWordHighlight.ring.scale.set(scale, scale, 1);

            // Pulse opacity
            this.currentWordHighlight.ring.material.opacity = 0.5 + pulse * 0.4;

            // Make ring always face camera
            this.currentWordHighlight.ring.lookAt(this.camera.position);
        }

        // Animate target word highlight (rotating effect)
        if (this.targetWordHighlight) {
            this.targetWordHighlight.time += 0.02;

            // Rotate the ring
            this.targetWordHighlight.ring.rotation.z = this.targetWordHighlight.time;

            // Make ring always face camera
            this.targetWordHighlight.ring.lookAt(this.camera.position);
            this.targetWordHighlight.ring.rotation.z = this.targetWordHighlight.time;
        }

        if (this.renderer && this.scene && this.camera) {
            this.renderer.render(this.scene, this.camera);
        }
    }

    getWordColor(word) {
        if (this.wordObjects.has(word)) {
            return this.wordObjects.get(word).color;
        }
        return null;
    }

    getAllWords() {
        return Array.from(this.wordObjects.keys());
    }

    highlightCurrentWord(word) {
        // Clear previous highlight
        if (this.currentWordHighlight) {
            const prevObj = this.wordObjects.get(this.currentWordHighlight.word);
            if (prevObj && prevObj.originalScale) {
                // Restore original values
                prevObj.mesh.scale.copy(prevObj.originalScale);
                prevObj.mesh.material.emissiveIntensity = prevObj.originalEmissive;
                delete prevObj.originalScale;
                delete prevObj.originalEmissive;
            }
            this.scene.remove(this.currentWordHighlight.ring);
            this.currentWordHighlight.ring.geometry.dispose();
            this.currentWordHighlight.ring.material.dispose();
            this.currentWordHighlight = null;
        }

        if (!word || !this.wordObjects.has(word)) {
            return;
        }

        const obj = this.wordObjects.get(word);

        // Save original values if not already saved
        if (!obj.originalScale) {
            obj.originalScale = obj.mesh.scale.clone();
            obj.originalEmissive = obj.mesh.material.emissiveIntensity;
        }

        // Create a pulsing ring around the current word
        const ringGeometry = new THREE.RingGeometry(0.15, 0.2, 32);
        const ringMaterial = new THREE.MeshBasicMaterial({
            color: 0xffaa00,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.8
        });
        const ring = new THREE.Mesh(ringGeometry, ringMaterial);

        ring.position.set(obj.x, obj.y, obj.z);
        ring.lookAt(this.camera.position);

        this.scene.add(ring);

        // Store reference for animation and cleanup
        this.currentWordHighlight = {
            ring: ring,
            word: word,
            time: 0
        };

        // Make the sphere slightly bigger and brighter
        obj.mesh.scale.set(1.5, 1.5, 1.5);
        obj.mesh.material.emissiveIntensity = 0.6;
    }

    clearCurrentWordHighlight() {
        if (this.currentWordHighlight) {
            // Reset the word's sphere to original values
            const obj = this.wordObjects.get(this.currentWordHighlight.word);
            if (obj && obj.originalScale) {
                obj.mesh.scale.copy(obj.originalScale);
                obj.mesh.material.emissiveIntensity = obj.originalEmissive;
                delete obj.originalScale;
                delete obj.originalEmissive;
            }

            // Remove the ring
            this.scene.remove(this.currentWordHighlight.ring);
            this.currentWordHighlight.ring.geometry.dispose();
            this.currentWordHighlight.ring.material.dispose();
            this.currentWordHighlight = null;
        }
    }

    highlightTargetWord(word) {
        // Clear previous target highlight
        if (this.targetWordHighlight) {
            const prevObj = this.wordObjects.get(this.targetWordHighlight.word);
            if (prevObj && prevObj.targetOriginalScale) {
                // Restore original values
                prevObj.mesh.scale.copy(prevObj.targetOriginalScale);
                prevObj.mesh.material.emissiveIntensity = prevObj.targetOriginalEmissive;
                delete prevObj.targetOriginalScale;
                delete prevObj.targetOriginalEmissive;
            }
            this.scene.remove(this.targetWordHighlight.ring);
            this.targetWordHighlight.ring.geometry.dispose();
            this.targetWordHighlight.ring.material.dispose();
            this.targetWordHighlight = null;
        }

        if (!word || !this.wordObjects.has(word)) {
            return;
        }

        const obj = this.wordObjects.get(word);

        // Save original values if not already saved
        if (!obj.targetOriginalScale) {
            obj.targetOriginalScale = obj.mesh.scale.clone();
            obj.targetOriginalEmissive = obj.mesh.material.emissiveIntensity;
        }

        // Create a star/target marker for the target word
        const ringGeometry = new THREE.RingGeometry(0.18, 0.25, 32);
        const ringMaterial = new THREE.MeshBasicMaterial({
            color: 0x10b981, // Green color for target
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.9
        });
        const ring = new THREE.Mesh(ringGeometry, ringMaterial);

        ring.position.set(obj.x, obj.y, obj.z);
        ring.lookAt(this.camera.position);

        this.scene.add(ring);

        // Store reference for animation
        this.targetWordHighlight = {
            ring: ring,
            word: word,
            time: 0
        };

        // Make target sphere bigger
        obj.mesh.scale.set(1.3, 1.3, 1.3);
        obj.mesh.material.emissiveIntensity = 0.5;
    }

    clearTargetWordHighlight() {
        if (this.targetWordHighlight) {
            // Reset the word's sphere to original values
            const obj = this.wordObjects.get(this.targetWordHighlight.word);
            if (obj && obj.targetOriginalScale) {
                obj.mesh.scale.copy(obj.targetOriginalScale);
                obj.mesh.material.emissiveIntensity = obj.targetOriginalEmissive;
                delete obj.targetOriginalScale;
                delete obj.targetOriginalEmissive;
            }

            // Remove the ring
            this.scene.remove(this.targetWordHighlight.ring);
            this.targetWordHighlight.ring.geometry.dispose();
            this.targetWordHighlight.ring.material.dispose();
            this.targetWordHighlight = null;
        }
    }
}
