import numpy as np
from flask import Flask, render_template, jsonify, request
from sklearn.decomposition import PCA
from sklearn.manifold import TSNE
from sklearn.metrics.pairwise import cosine_similarity
import gensim.downloader as api
import pickle
import os
from pathlib import Path

app = Flask(__name__,
            template_folder='templates',
            static_folder='static')

# Helper functions for Russian model
POS_TAGS = ['NOUN', 'PROPN', 'ADJ', 'VERB', 'ADV', 'NUM']

def key(model, word):
    """Find word key in model vocabulary with POS tag"""
    word = word.lower()
    for pos in POS_TAGS:
        k = f'{word}_{pos}'
        if k in model:
            return k
    # Try without tag
    if word in model:
        return word
    return None

def clean(token):
    """Remove POS tag for readable output"""
    return token.split('_')[0]

class WordVectorGame:
    def __init__(self):
        self.model = None
        self.vocab = []
        self.vectors_2d = None
        self.vectors_3d = None
        self.vectors_full = None
        self.word_to_idx = {}
        self.load_model()

    def load_model(self):
        """Load pre-trained word embeddings model"""
        cache_file = Path('cache/word_vectors_ru.pkl')

        if cache_file.exists():
            import os
            file_size = os.path.getsize(cache_file)
            file_size_mb = file_size / (1024 * 1024)
            print(f"Loading cached model... ({file_size_mb:.1f} MB)")
            print("This may take 30-60 seconds depending on your disk speed...")

            with open(cache_file, 'rb') as f:
                data = pickle.load(f)
                self.vocab = data['vocab']
                self.vectors_2d = data['vectors_2d']
                self.vectors_3d = data.get('vectors_3d', None)
                self.vectors_full = data['vectors_full']
                self.word_to_idx = data['word_to_idx']
                self.model = data['model']

            print(f"✓ Loaded {len(self.vocab)} words from cache")

            # If old cache without 3D, create it
            if self.vectors_3d is None:
                print("Adding 3D vectors to cache...")
                pca_3d = PCA(n_components=3)
                self.vectors_3d = pca_3d.fit_transform(self.vectors_full)
                self.vectors_3d = (self.vectors_3d - self.vectors_3d.mean(axis=0)) / self.vectors_3d.std(axis=0)

                # Update cache
                with open(cache_file, 'wb') as f_out:
                    pickle.dump({
                        'vocab': self.vocab,
                        'vectors_2d': self.vectors_2d,
                        'vectors_3d': self.vectors_3d,
                        'vectors_full': self.vectors_full,
                        'word_to_idx': self.word_to_idx,
                        'model': self.model
                    }, f_out)
        else:
            print("="*60)
            print("FIRST TIME SETUP - This will take 5-10 minutes")
            print("="*60)
            print("Step 1/5: Downloading Russian word2vec model...")
            # Load Russian word2vec model
            self.model = api.load('word2vec-ruscorpora-300')
            print("✓ Model downloaded")

            print("\nStep 2/5: Extracting and cleaning words...")
            # Select all words and clean them
            all_words = []
            seen_cleaned = set()
            total_tokens = len(self.model.index_to_key)

            for i, token in enumerate(self.model.index_to_key):
                cleaned = clean(token)
                if cleaned not in seen_cleaned and len(cleaned) > 2:
                    all_words.append(token)
                    seen_cleaned.add(cleaned)

                # Progress indicator every 10000 words
                if (i + 1) % 10000 == 0:
                    progress = (i + 1) / total_tokens * 100
                    print(f"  Processing: {i+1}/{total_tokens} tokens ({progress:.1f}%) - Found {len(all_words)} unique words", end='\r')

            print(f"\n✓ Found {len(all_words)} unique words from {total_tokens} tokens")

            self.vocab = [clean(w) for w in all_words]
            self.word_to_idx = {word: idx for idx, word in enumerate(self.vocab)}

            print("\nStep 3/5: Extracting 300D vectors...")
            # Get full-dimensional vectors
            self.vectors_full = np.array([self.model[w] for w in all_words])
            print(f"✓ Extracted {len(all_words)} vectors of 300 dimensions")

            # Reduce to 2D and 3D using PCA for visualization
            print("\nStep 4/5: Reducing dimensions with PCA to 2D...")
            pca_2d = PCA(n_components=2)
            self.vectors_2d = pca_2d.fit_transform(self.vectors_full)
            print("✓ 2D projection complete")

            print("\nStep 5/5: Reducing dimensions with PCA to 3D...")
            pca_3d = PCA(n_components=3)
            self.vectors_3d = pca_3d.fit_transform(self.vectors_full)
            print("✓ 3D projection complete")

            print("\nNormalizing vectors...")
            # Normalize for better visualization
            self.vectors_2d = (self.vectors_2d - self.vectors_2d.mean(axis=0)) / self.vectors_2d.std(axis=0)
            self.vectors_3d = (self.vectors_3d - self.vectors_3d.mean(axis=0)) / self.vectors_3d.std(axis=0)
            print("✓ Normalization complete")

            # Cache the processed data
            print("\nSaving to cache for faster future loading...")
            cache_file.parent.mkdir(exist_ok=True)
            with open(cache_file, 'wb') as f:
                pickle.dump({
                    'vocab': self.vocab,
                    'vectors_2d': self.vectors_2d,
                    'vectors_3d': self.vectors_3d,
                    'vectors_full': self.vectors_full,
                    'word_to_idx': self.word_to_idx,
                    'model': self.model
                }, f)

            import os
            cache_size_mb = os.path.getsize(cache_file) / (1024 * 1024)
            print(f"✓ Cache saved ({cache_size_mb:.1f} MB)")
            print("="*60)
            print(f"✅ SETUP COMPLETE! Loaded {len(self.vocab)} words")
            print("="*60)

    def get_nearest_words(self, vector, top_k=5):
        """Find nearest words to a given 2D vector"""
        distances = np.linalg.norm(self.vectors_2d - vector, axis=1)
        nearest_indices = np.argsort(distances)[:top_k]
        return [(self.vocab[idx], float(distances[idx])) for idx in nearest_indices]

    def get_word_vector(self, word):
        """Get 2D vector for a word"""
        if word in self.word_to_idx:
            idx = self.word_to_idx[word]
            return self.vectors_2d[idx].tolist()
        return None

    def add_vectors(self, word1, word2):
        """Add two word vectors"""
        if word1 in self.word_to_idx and word2 in self.word_to_idx:
            vec1 = self.vectors_2d[self.word_to_idx[word1]]
            vec2 = self.vectors_2d[self.word_to_idx[word2]]
            result_vec = vec1 + vec2
            return result_vec.tolist()
        return None

    def subtract_vectors(self, word1, word2):
        """Subtract word2 from word1"""
        if word1 in self.word_to_idx and word2 in self.word_to_idx:
            vec1 = self.vectors_2d[self.word_to_idx[word1]]
            vec2 = self.vectors_2d[self.word_to_idx[word2]]
            result_vec = vec1 - vec2
            return result_vec.tolist()
        return None

    def find_similar_words(self, word, top_k=5):
        """Find most similar words using full-dimensional vectors and model"""
        word_key = key(self.model, word)
        if not word_key:
            print(f"Word '{word}' not found in model vocabulary")
            # Try to find similar words in vocab
            word_lower = word.lower()
            suggestions = [w for w in self.vocab if word_lower in w.lower()][:5]
            if suggestions:
                print(f"  Similar words in vocabulary: {', '.join(suggestions)}")
            return None

        try:
            similar = self.model.most_similar(word_key, topn=top_k)
            results = []

            # Add query word itself first
            cleaned_query = clean(word_key)
            if cleaned_query in self.word_to_idx:
                idx = self.word_to_idx[cleaned_query]
                results.append({
                    'word': cleaned_query,
                    'similarity': 1.0,  # Perfect similarity to itself
                    'x': float(self.vectors_2d[idx][0]),
                    'y': float(self.vectors_2d[idx][1]),
                    'x3d': float(self.vectors_3d[idx][0]),
                    'y3d': float(self.vectors_3d[idx][1]),
                    'z3d': float(self.vectors_3d[idx][2])
                })

            # Add similar words
            for token, score in similar:
                cleaned_word = clean(token)
                if cleaned_word in self.word_to_idx:
                    idx = self.word_to_idx[cleaned_word]
                    results.append({
                        'word': cleaned_word,
                        'similarity': float(score),
                        'x': float(self.vectors_2d[idx][0]),
                        'y': float(self.vectors_2d[idx][1]),
                        'x3d': float(self.vectors_3d[idx][0]),
                        'y3d': float(self.vectors_3d[idx][1]),
                        'z3d': float(self.vectors_3d[idx][2])
                    })
            return results
        except Exception as e:
            print(f"Error finding similar words for '{word}': {e}")
            return None

    def calculate_cosine_distance(self, word1, word2):
        """Calculate cosine similarity between two words"""
        key1 = key(self.model, word1)
        key2 = key(self.model, word2)

        if not key1 or not key2:
            return None

        try:
            similarity = self.model.similarity(key1, key2)
            return float(similarity)
        except:
            return None

    def analogy(self, a, b, c, top_k=5):
        """Solve analogy: b - a + c = ?"""
        key_a = key(self.model, a)
        key_b = key(self.model, b)
        key_c = key(self.model, c)

        if not all([key_a, key_b, key_c]):
            return None

        try:
            results = self.model.most_similar(
                positive=[key_b, key_c],
                negative=[key_a],
                topn=top_k
            )

            analogies = []

            # Add input words first
            for key_word, orig_word in [(key_a, a), (key_b, b), (key_c, c)]:
                cleaned_word = clean(key_word)
                if cleaned_word in self.word_to_idx:
                    idx = self.word_to_idx[cleaned_word]
                    analogies.append({
                        'word': cleaned_word,
                        'similarity': None,  # No similarity for input words
                        'is_input': True,
                        'x': float(self.vectors_2d[idx][0]),
                        'y': float(self.vectors_2d[idx][1]),
                        'x3d': float(self.vectors_3d[idx][0]),
                        'y3d': float(self.vectors_3d[idx][1]),
                        'z3d': float(self.vectors_3d[idx][2])
                    })

            # Add result words
            for token, score in results:
                cleaned_word = clean(token)
                if cleaned_word in self.word_to_idx:
                    idx = self.word_to_idx[cleaned_word]
                    analogies.append({
                        'word': cleaned_word,
                        'similarity': float(score),
                        'is_input': False,
                        'x': float(self.vectors_2d[idx][0]),
                        'y': float(self.vectors_2d[idx][1]),
                        'x3d': float(self.vectors_3d[idx][0]),
                        'y3d': float(self.vectors_3d[idx][1]),
                        'z3d': float(self.vectors_3d[idx][2])
                    })
            return analogies
        except:
            return None

# Initialize the game
game = WordVectorGame()

@app.route('/')
def index():
    """Serve the home page"""
    return render_template('home.html')

@app.route('/similar')
def similar_page():
    """Serve the similar words page"""
    return render_template('similar.html')

@app.route('/cosine')
def cosine_page():
    """Serve the cosine distance page"""
    return render_template('cosine.html')

@app.route('/analogy')
def analogy_page():
    """Serve the analogy page"""
    return render_template('analogy.html')

@app.route('/game')
def game_page():
    """Serve the word game page"""
    return render_template('game.html')

@app.route('/embeddings')
def embeddings_page():
    """Serve the embeddings explorer page"""
    return render_template('embeddings.html')

@app.route('/api/words')
def get_words():
    """Get all words and their 2D and 3D positions"""
    words_data = []
    for word, idx in game.word_to_idx.items():
        x, y = game.vectors_2d[idx]
        x3d, y3d, z3d = game.vectors_3d[idx]
        words_data.append({
            'word': word,
            'x': float(x),
            'y': float(y),
            'x3d': float(x3d),
            'y3d': float(y3d),
            'z3d': float(z3d)
        })
    return jsonify(words_data)

@app.route('/api/nearest', methods=['POST'])
def get_nearest():
    """Find nearest words to a given position"""
    data = request.json
    x = data.get('x', 0)
    y = data.get('y', 0)
    top_k = data.get('top_k', 5)

    vector = np.array([x, y])
    nearest = game.get_nearest_words(vector, top_k)

    return jsonify({
        'nearest_words': [{'word': word, 'distance': dist} for word, dist in nearest]
    })

@app.route('/api/word_vector/<word>')
def get_word_vector_route(word):
    """Get vector for a specific word"""
    vector = game.get_word_vector(word)
    if vector:
        return jsonify({'word': word, 'vector': vector})
    return jsonify({'error': 'Word not found'}), 404

@app.route('/api/add', methods=['POST'])
def add_vectors():
    """Add two word vectors"""
    data = request.json
    word1 = data.get('word1')
    word2 = data.get('word2')

    result = game.add_vectors(word1, word2)
    if result:
        nearest = game.get_nearest_words(np.array(result), 5)
        return jsonify({
            'result_vector': result,
            'nearest_words': [{'word': word, 'distance': dist} for word, dist in nearest],
            'operation': f"{word1} + {word2}"
        })
    return jsonify({'error': 'Words not found'}), 404

@app.route('/api/subtract', methods=['POST'])
def subtract_vectors():
    """Subtract two word vectors"""
    data = request.json
    word1 = data.get('word1')
    word2 = data.get('word2')

    result = game.subtract_vectors(word1, word2)
    if result:
        nearest = game.get_nearest_words(np.array(result), 5)
        return jsonify({
            'result_vector': result,
            'nearest_words': [{'word': word, 'distance': dist} for word, dist in nearest],
            'operation': f"{word1} - {word2}"
        })
    return jsonify({'error': 'Words not found'}), 404

@app.route('/api/search/<query>')
def search_words(query):
    """Search for words containing the query"""
    query_lower = query.lower()
    matches = [word for word in game.vocab if query_lower in word.lower()][:20]

    results = []
    for word in matches:
        vector = game.get_word_vector(word)
        results.append({
            'word': word,
            'vector': vector
        })

    return jsonify(results)

@app.route('/api/similar/<word>')
def find_similar(word):
    """Find most similar words using full embeddings"""
    top_k = request.args.get('top_k', default=5, type=int)
    results = game.find_similar_words(word, top_k)

    if results:
        return jsonify({
            'word': word,
            'similar_words': results
        })
    return jsonify({'error': f'Word "{word}" not found'}), 404

@app.route('/api/cosine', methods=['POST'])
def cosine_distance():
    """Calculate cosine similarity between two words"""
    data = request.json
    word1 = data.get('word1')
    word2 = data.get('word2')

    if not word1 or not word2:
        return jsonify({'error': 'Both words required'}), 400

    similarity = game.calculate_cosine_distance(word1, word2)

    if similarity is not None:
        # Get coordinates for both words
        words_data = []
        for word in [word1, word2]:
            word_lower = word.lower()
            if word_lower in game.word_to_idx:
                idx = game.word_to_idx[word_lower]
                words_data.append({
                    'word': word_lower,
                    'x': float(game.vectors_2d[idx][0]),
                    'y': float(game.vectors_2d[idx][1]),
                    'x3d': float(game.vectors_3d[idx][0]),
                    'y3d': float(game.vectors_3d[idx][1]),
                    'z3d': float(game.vectors_3d[idx][2])
                })

        return jsonify({
            'word1': word1,
            'word2': word2,
            'cosine_similarity': similarity,
            'cosine_distance': 1 - similarity,
            'words_data': words_data
        })
    return jsonify({'error': 'One or both words not found'}), 404

@app.route('/api/analogy', methods=['POST'])
def solve_analogy():
    """Solve word analogy: a is to b as c is to ?"""
    data = request.json
    a = data.get('a')
    b = data.get('b')
    c = data.get('c')
    top_k = data.get('top_k', 5)

    if not all([a, b, c]):
        return jsonify({'error': 'All three words (a, b, c) required'}), 400

    results = game.analogy(a, b, c, top_k)

    if results:
        return jsonify({
            'query': f'{a} → {b} :: {c} → ?',
            'formula': f'{b} - {a} + {c}',
            'results': results
        })
    return jsonify({'error': 'One or more words not found'}), 404

@app.route('/api/game/init', methods=['POST'])
def game_init():
    """Initialize a new word game with start and target words"""
    data = request.json
    start_word = data.get('start')
    target_word = data.get('target')

    if not all([start_word, target_word]):
        return jsonify({'error': 'start and target words required'}), 400

    # Validate both words exist
    start_key = key(game.model, start_word)
    target_key = key(game.model, target_word)

    if not start_key:
        return jsonify({'error': f'Start word "{start_word}" not found'}), 404
    if not target_key:
        return jsonify({'error': f'Target word "{target_word}" not found'}), 404

    # Get coordinates for both words
    start_clean = clean(start_key)
    target_clean = clean(target_key)

    start_idx = game.word_to_idx.get(start_clean)
    target_idx = game.word_to_idx.get(target_clean)

    if start_idx is None or target_idx is None:
        return jsonify({'error': 'One or both words not in visualization'}), 404

    # Calculate initial similarity
    initial_similarity = game.calculate_cosine_distance(start_word, target_word)

    return jsonify({
        'start_word': start_clean,
        'target_word': target_clean,
        'initial_similarity': float(initial_similarity) if initial_similarity else 0.0,
        'start_coords': {
            'x': float(game.vectors_2d[start_idx][0]),
            'y': float(game.vectors_2d[start_idx][1]),
            'x3d': float(game.vectors_3d[start_idx][0]),
            'y3d': float(game.vectors_3d[start_idx][1]),
            'z3d': float(game.vectors_3d[start_idx][2])
        },
        'target_coords': {
            'x': float(game.vectors_2d[target_idx][0]),
            'y': float(game.vectors_2d[target_idx][1]),
            'x3d': float(game.vectors_3d[target_idx][0]),
            'y3d': float(game.vectors_3d[target_idx][1]),
            'z3d': float(game.vectors_3d[target_idx][2])
        }
    })

@app.route('/api/game/step', methods=['POST'])
def game_step():
    """Calculate next step in word game - returns top 3 checkpoint options"""
    data = request.json
    current_word = data.get('current')
    operation_word = data.get('operation_word')
    operation_type = data.get('operation_type')  # '+' or '-'
    target_word = data.get('target')

    if not all([current_word, operation_word, operation_type, target_word]):
        return jsonify({'error': 'current, operation_word, operation_type, and target required'}), 400

    if operation_type not in ['+', '-']:
        return jsonify({'error': 'operation_type must be + or -'}), 400

    # Validate operation word exists
    op_key = key(game.model, operation_word)
    if not op_key:
        return jsonify({'error': f'Operation word "{operation_word}" not found'}), 404

    # ANTI-CHEAT: Check if operation word is too similar to target
    # This prevents players from just typing the target word directly
    MIN_DISTANCE_FROM_TARGET = 0.5  # Max similarity allowed is 0.5
    op_target_similarity = game.calculate_cosine_distance(operation_word, target_word)

    if op_target_similarity is not None and op_target_similarity > MIN_DISTANCE_FROM_TARGET:
        return jsonify({
            'error': f'Слишком близко к цели! Слово "{operation_word}" имеет сходство {op_target_similarity:.3f} с целевым словом "{target_word}". Используйте более отдалённые слова (сходство должно быть ≤ {MIN_DISTANCE_FROM_TARGET}).',
            'type': 'too_similar',
            'similarity': float(op_target_similarity),
            'threshold': MIN_DISTANCE_FROM_TARGET
        }), 400

    # Calculate result using analogy
    if operation_type == '+':
        # For addition: current + operation_word
        # We use the trick: 0 - 0 + current + operation_word ≈ similar to both
        # Better approach: use actual vector addition
        current_key = key(game.model, current_word)
        if not current_key:
            return jsonify({'error': f'Current word "{current_word}" not found'}), 404

        # Get full vectors and add them
        current_vec = game.model[current_key]
        op_vec = game.model[op_key]
        result_vec = current_vec + op_vec

        # Normalize the result vector
        result_vec = result_vec / np.linalg.norm(result_vec)

        # Find most similar words to the result vector
        similar_words = game.model.similar_by_vector(result_vec, topn=10)
    else:
        # For subtraction: current - operation_word
        current_key = key(game.model, current_word)
        if not current_key:
            return jsonify({'error': f'Current word "{current_word}" not found'}), 404

        current_vec = game.model[current_key]
        op_vec = game.model[op_key]
        result_vec = current_vec - op_vec

        # Normalize the result vector
        result_vec = result_vec / np.linalg.norm(result_vec)

        similar_words = game.model.similar_by_vector(result_vec, topn=10)

    # Convert to clean words and filter out input words
    checkpoints = []
    current_clean = clean(key(game.model, current_word))
    op_clean = clean(op_key)

    for token, score in similar_words:
        cleaned = clean(token)
        # Skip the input words themselves
        if cleaned in [current_clean, op_clean]:
            continue

        if cleaned in game.word_to_idx:
            idx = game.word_to_idx[cleaned]
            # Calculate similarity with target
            target_sim = game.calculate_cosine_distance(cleaned, target_word)

            checkpoints.append({
                'word': cleaned,
                'operation_similarity': float(score),
                'target_similarity': float(target_sim) if target_sim else 0.0,
                'x': float(game.vectors_2d[idx][0]),
                'y': float(game.vectors_2d[idx][1]),
                'x3d': float(game.vectors_3d[idx][0]),
                'y3d': float(game.vectors_3d[idx][1]),
                'z3d': float(game.vectors_3d[idx][2])
            })

    if not checkpoints:
        return jsonify({'error': 'No valid checkpoints found'}), 404

    # Sort by target_similarity (descending) and take top 3
    # This ensures we show words that actually get closer to the target
    checkpoints.sort(key=lambda x: x['target_similarity'], reverse=True)
    checkpoints = checkpoints[:3]

    return jsonify({
        'checkpoints': checkpoints,
        'operation': f'{current_word} {operation_type} {operation_word}'
    })

@app.route('/api/game/check_victory', methods=['POST'])
def check_victory():
    """Check if current word is close enough to target (similarity >= 0.9)"""
    data = request.json
    current_word = data.get('current')
    target_word = data.get('target')

    if not all([current_word, target_word]):
        return jsonify({'error': 'current and target words required'}), 400

    similarity = game.calculate_cosine_distance(current_word, target_word)

    if similarity is None:
        return jsonify({'error': 'Could not calculate similarity'}), 404

    is_victory = similarity >= 0.8

    return jsonify({
        'similarity': float(similarity),
        'is_victory': is_victory,
        'threshold': 0.8
    })

@app.route('/api/game/random_words')
def get_random_words():
    """Get two random words for game start"""
    import random

    # Get random sample of words from vocabulary
    # Ensure we pick common, interesting words
    vocab_size = len(game.vocab)

    # Pick words from first 30% of vocabulary (more common words)
    common_range = min(vocab_size, int(vocab_size * 0.3))

    # Get two different random words
    indices = random.sample(range(common_range), 2)
    word1 = game.vocab[indices[0]]
    word2 = game.vocab[indices[1]]

    return jsonify({
        'start_word': word1,
        'target_word': word2
    })

@app.route('/api/embedding/<word>')
def get_full_embedding(word):
    """Get full 300D embedding vector for a word"""
    word_key = key(game.model, word)
    if not word_key:
        return jsonify({'error': f'Word "{word}" not found'}), 404

    try:
        # Get full 300D vector from model
        vector = game.model[word_key].tolist()
        cleaned_word = clean(word_key)

        return jsonify({
            'word': cleaned_word,
            'vector': vector,
            'dimensions': len(vector)
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/vector_to_word', methods=['POST'])
def find_word_from_vector():
    """Find nearest word to a given 300D vector"""
    data = request.json
    vector = data.get('vector')
    top_k = data.get('top_k', 5)

    if not vector:
        return jsonify({'error': 'vector required'}), 400

    if len(vector) != 300:
        return jsonify({'error': f'Vector must be 300-dimensional, got {len(vector)}'}), 400

    try:
        # Convert to numpy array and normalize
        vec = np.array(vector, dtype=np.float32)
        vec = vec / np.linalg.norm(vec)

        # Find most similar words
        similar_words = game.model.similar_by_vector(vec, topn=top_k)

        results = []
        for token, score in similar_words:
            cleaned = clean(token)
            if cleaned in game.word_to_idx:
                idx = game.word_to_idx[cleaned]
                results.append({
                    'word': cleaned,
                    'similarity': float(score),
                    'x': float(game.vectors_2d[idx][0]),
                    'y': float(game.vectors_2d[idx][1]),
                    'x3d': float(game.vectors_3d[idx][0]),
                    'y3d': float(game.vectors_3d[idx][1]),
                    'z3d': float(game.vectors_3d[idx][2])
                })

        return jsonify({
            'matches': results
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5002)
