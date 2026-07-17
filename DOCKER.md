# Docker Deployment Guide

Инструкция по запуску приложения "Векторная Лаборатория Слов" в Docker-контейнере.

## Быстрый старт

### Вариант 1: Docker Compose (рекомендуется)

1. Перейдите в директорию приложения:
```bash
cd src/bienaley
```

2. Запустите контейнер:
```bash
docker-compose up -d
```

3. Откройте в браузере:
```
http://localhost:5002
```

### Вариант 2: Docker команды напрямую

1. Соберите образ (из корня проекта):
```bash
docker build -f src/bienaley/Dockerfile -t bienaley-app .
```

2. Запустите контейнер:
```bash
docker run -d \
  --name bienaley \
  -p 5002:5002 \
  -v bienaley-cache:/app/cache \
  bienaley-app
```

3. Откройте в браузере:
```
http://localhost:5002
```

## Управление контейнером

### Просмотр логов
```bash
docker-compose logs -f
# или
docker logs -f bienaley
```

### Остановка
```bash
docker-compose down
# или
docker stop bienaley
```

### Перезапуск
```bash
docker-compose restart
# или
docker restart bienaley
```

### Удаление контейнера и кэша
```bash
docker-compose down -v
# или
docker stop bienaley
docker rm bienaley
docker volume rm bienaley-cache
```

## Первый запуск

При первом запуске приложение автоматически:
1. Загрузит русскую модель word2vec (~500 MB)
2. Обработает и закэширует данные
3. Процесс займет 5-10 минут

Благодаря Docker volume `bienaley-cache`, модель загрузится только один раз. При последующих запусках приложение стартует за несколько секунд.

## Переменные окружения

Вы можете изменить параметры в `docker-compose.yml`:

```yaml
environment:
  - FLASK_APP=word_vector_game.py
  - PYTHONUNBUFFERED=1
  - FLASK_DEBUG=False  # Для продакшена
```

## Разработка

Для разработки можно подключить локальные файлы:

```yaml
volumes:
  - word-embeddings-cache:/app/cache
  - ./static:/app/static
  - ./templates:/app/templates
```

Раскомментируйте эти строки в `docker-compose.yml`.

## Требования

- Docker 20.10+
- Docker Compose 2.0+ (опционально)
- ~2 GB свободного места для образа и кэша

## Порты

По умолчанию приложение доступно на порту **5002**.

Чтобы изменить порт, отредактируйте `docker-compose.yml`:
```yaml
ports:
  - "8080:5002"  # Теперь доступно на http://localhost:8080
```

## Health Check

Контейнер автоматически проверяет работоспособность приложения каждые 30 секунд.

Проверить статус:
```bash
docker inspect --format='{{json .State.Health}}' bienaley | jq
```

## Troubleshooting

### Проблема: Контейнер не запускается
```bash
docker-compose logs bienaley
```

### Проблема: Порт 5002 занят
Измените порт в `docker-compose.yml` или остановите процесс:
```bash
lsof -ti:5002 | xargs kill
```

### Проблема: Медленная загрузка модели
Это нормально для первого запуска. Следите за логами:
```bash
docker-compose logs -f bienaley
```

### Полная переустановка
```bash
docker-compose down -v
docker rmi bienaley-app
docker-compose up --build -d
```

## Архитектура Docker

```
┌─────────────────────────────────────┐
│  Host Machine                       │
│  ┌───────────────────────────────┐  │
│  │  Docker Container             │  │
│  │  ┌─────────────────────────┐  │  │
│  │  │  Flask App (port 5002)  │  │  │
│  │  │  - word_vector_game.py  │  │  │
│  │  │  - gensim + word2vec    │  │  │
│  │  └─────────────────────────┘  │  │
│  │  ┌─────────────────────────┐  │  │
│  │  │  /app/cache (volume)    │  │  │
│  │  │  - word_vectors_ru.pkl  │  │  │
│  │  └─────────────────────────┘  │  │
│  └───────────────────────────────┘  │
│          ↕ Port 5002                │
└─────────────────────────────────────┘
         ↕ http://localhost:5002
    ┌──────────────┐
    │   Browser    │
    └──────────────┘
```

## Продакшен

Для продакшен-деплоя рекомендуется:

1. Отключить debug-режим:
```python
# word_vector_game.py
app.run(debug=False, host='0.0.0.0', port=5002)
```

2. Использовать production WSGI сервер (Gunicorn):
```dockerfile
# В Dockerfile
CMD ["gunicorn", "--bind", "0.0.0.0:5002", "--workers", "4", "word_vector_game:app"]
```

3. Добавить в зависимости:
```bash
uv add gunicorn
```
