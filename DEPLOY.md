# Инструкция по развертыванию на удаленном сервере (без Docker)

## Шаг 1: Перенос файлов на сервер

### Вариант 1: Через Git (самый простой)
```bash
# На сервере
git clone <URL_вашего_репозитория>
cd bienaley
```

### Вариант 2: Через rsync (если Git недоступен)
```bash
# На вашей локальной машине
rsync -avz --progress \
  --exclude='.venv' \
  --exclude='__pycache__' \
  --exclude='*.pyc' \
  --exclude='.DS_Store' \
  --exclude='uv.lock' \
  --exclude='cache' \
  /Users/maks/repos/bienaley/ \
  user@server-ip:/home/user/bienaley/
```

### Вариант 3: Через tar + scp
```bash
# На локальной машине - упаковка
cd /Users/maks/repos/bienaley
tar czf ../bienaley.tar.gz \
  --exclude='.venv' \
  --exclude='__pycache__' \
  --exclude='*.pyc' \
  --exclude='.DS_Store' \
  --exclude='cache' \
  .

# Копирование
scp ../bienaley.tar.gz user@server-ip:/home/user/

# На сервере - распаковка
ssh user@server-ip
cd /home/user
mkdir bienaley
tar xzf bienaley.tar.gz -C bienaley
cd bienaley
```

---

## Шаг 2: Установка Python (если нет)

```bash
# Проверка версии
python3 --version

# Если версия < 3.11, установите:
# Ubuntu/Debian
sudo apt update
sudo apt install python3.11 python3.11-venv python3-pip -y

# CentOS/RHEL/Rocky Linux
sudo dnf install python3.11 -y
```

---

## Шаг 3: Установка UV

```bash
# Установка UV
curl -LsSf https://astral.sh/uv/install.sh | sh

# Применить изменения в текущей сессии
source $HOME/.cargo/env

# Или добавить в .bashrc для постоянного использования
echo 'source $HOME/.cargo/env' >> ~/.bashrc

# Проверка установки
uv --version
```

---

## Шаг 4: Установка системных зависимостей

```bash
# Для Ubuntu/Debian
sudo apt install -y \
  build-essential \
  python3-dev

# Для CentOS/RHEL
sudo dnf groupinstall "Development Tools"
sudo dnf install python3-devel
```

---

## Шаг 5: Установка зависимостей проекта

```bash
cd /home/user/bienaley

# Синхронизация всех зависимостей
uv sync

# Это создаст виртуальное окружение .venv и установит все пакеты
# Может занять 5-10 минут
```

---

## Шаг 6: Загрузка моделей spaCy

```bash
# Активация виртуального окружения
source .venv/bin/activate

# Загрузка русской модели
python -m spacy download ru_core_news_sm

# Деактивация (если нужно)
deactivate
```

---

## Шаг 7: Тестовый запуск

```bash
# Запуск через UV (рекомендуется)
cd /home/user/bienaley
uv run python word_vector_game.py

# Или с активированным окружением
source .venv/bin/activate
python word_vector_game.py
```

Приложение запустится на `http://0.0.0.0:5000`

---

## Шаг 8: Production запуск (рекомендуется)

### 8.1 Установка Gunicorn
```bash
cd /home/user/bienaley
uv add gunicorn
```

### 8.2 Запуск с Gunicorn
```bash
cd /home/user/bienaley

# 4 worker процесса, порт 5000
uv run gunicorn -w 4 -b 0.0.0.0:5000 word_vector_game:app

# С логированием
uv run gunicorn -w 4 -b 0.0.0.0:5000 \
  --access-logfile /tmp/bienaley-access.log \
  --error-logfile /tmp/bienaley-error.log \
  word_vector_game:app
```

---

## Шаг 9: Настройка автозапуска (systemd)

### Создайте файл сервиса
```bash
sudo nano /etc/systemd/system/bienaley.service
```

### Вставьте конфигурацию:
```ini
[Unit]
Description=Bienaley Word Vector Game
After=network.target

[Service]
Type=simple
User=your-username
WorkingDirectory=/home/user/bienaley
Environment="PATH=/home/user/bienaley/.venv/bin"
ExecStart=/home/user/bienaley/.venv/bin/gunicorn -w 4 -b 0.0.0.0:5000 word_vector_game:app
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
```

**⚠️ Замените:**
- `your-username` на ваше имя пользователя
- `/home/user/bienaley` на реальный путь

### Запуск сервиса
```bash
# Перезагрузка конфигурации systemd
sudo systemctl daemon-reload

# Включение автозапуска
sudo systemctl enable bienaley

# Запуск сервиса
sudo systemctl start bienaley

# Проверка статуса
sudo systemctl status bienaley

# Просмотр логов
sudo journalctl -u bienaley -f
```

### Управление сервисом
```bash
sudo systemctl stop bienaley      # Остановка
sudo systemctl restart bienaley   # Перезапуск
sudo systemctl status bienaley    # Статус
```

---

## Шаг 10: Настройка Nginx (опционально, для production)

### Установка Nginx
```bash
sudo apt install nginx -y
```

### Создание конфигурации
```bash
sudo nano /etc/nginx/sites-available/bienaley
```

### Конфигурация:
```nginx
server {
    listen 80;
    server_name your-domain.com;  # или IP адрес сервера

    location / {
        proxy_pass http://127.0.0.1:5000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # Таймауты
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Статические файлы
    location /static {
        alias /home/user/bienaley/static;
        expires 30d;
    }
}
```

### Активация конфигурации
```bash
# Создание симлинка
sudo ln -s /etc/nginx/sites-available/bienaley /etc/nginx/sites-enabled/

# Проверка конфигурации
sudo nginx -t

# Перезапуск Nginx
sudo systemctl restart nginx
```

---

## Шаг 11: Настройка Firewall

```bash
# Проверка статуса UFW
sudo ufw status

# Разрешение необходимых портов
sudo ufw allow 22/tcp    # SSH
sudo ufw allow 80/tcp    # HTTP
sudo ufw allow 443/tcp   # HTTPS (если используете SSL)

# Если нужен прямой доступ к приложению без Nginx
sudo ufw allow 5000/tcp

# Включение firewall (если был выключен)
sudo ufw enable
```

---

## Проверка работы

### Проверка на сервере
```bash
# Локальная проверка
curl http://localhost:5000

# С внешнего IP
curl http://localhost
```

### Проверка с локальной машины
```bash
# Замените на реальный IP сервера
curl http://server-ip:5000

# Или откройте в браузере
# http://server-ip:5000
```

---

## Решение проблем

### Просмотр логов
```bash
# Логи приложения (если через systemd)
sudo journalctl -u bienaley -f

# Логи Nginx
sudo tail -f /var/log/nginx/error.log
sudo tail -f /var/log/nginx/access.log

# Логи Gunicorn (если указали пути)
tail -f /tmp/bienaley-error.log
tail -f /tmp/bienaley-access.log
```

### Проверка портов
```bash
# Какие порты слушаются
sudo netstat -tulpn | grep :5000

# Или с помощью ss
sudo ss -tulpn | grep :5000
```

### Проверка процессов
```bash
# Поиск процесса Gunicorn
ps aux | grep gunicorn

# Использование памяти и CPU
htop

# Свободная память
free -h
```

### Перезапуск всего
```bash
# Перезапуск приложения
sudo systemctl restart bienaley

# Перезапуск Nginx
sudo systemctl restart nginx

# Проверка статуса
sudo systemctl status bienaley
sudo systemctl status nginx
```

---

## Быстрая справка по командам

```bash
# Запуск в режиме разработки (тестирование)
cd /home/user/bienaley
uv run python word_vector_game.py

# Запуск в production режиме
uv run gunicorn -w 4 -b 0.0.0.0:5000 word_vector_game:app

# Управление systemd сервисом
sudo systemctl start bienaley
sudo systemctl stop bienaley
sudo systemctl restart bienaley
sudo systemctl status bienaley
sudo journalctl -u bienaley -f

# Обновление кода
cd /home/user/bienaley
git pull  # если используете git
uv sync   # обновление зависимостей
sudo systemctl restart bienaley  # перезапуск
```

---

## Переменные окружения (если нужны API ключи)

```bash
# Создайте .env файл в корне проекта
nano /home/user/bienaley/.env
```

Добавьте:
```
OPENAI_API_KEY=your-key-here
ANOTHER_KEY=value
```

И обновите systemd service файл:
```ini
[Service]
EnvironmentFile=/home/user/bienaley/.env
```

---

## Итоговая структура

```
/home/user/bienaley/
├── .venv/                  # Виртуальное окружение (создано UV)
├── word_vector_game.py     # Flask приложение
├── static/                 # Статические файлы
├── templates/              # HTML шаблоны
├── pyproject.toml          # Конфигурация зависимостей
├── .env                    # Переменные окружения (опционально)
└── ...
```

Все готово! 🚀
