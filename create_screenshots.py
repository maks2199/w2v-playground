#!/usr/bin/env python3
"""
Скрипт для автоматического создания скриншотов приложения "Векторная Лаборатория Слов"
Использует Playwright для автоматизации браузера
"""

import asyncio
import sys
from pathlib import Path
from playwright.async_api import async_playwright

BASE_URL = "http://localhost:5002"
SCREENSHOT_DIR = Path("screenshots")
VIEWPORT_SIZE = {"width": 1400, "height": 900}

# Конфигурация скриншотов
SCREENSHOTS = [
    {
        "name": "game.png",
        "url": f"{BASE_URL}/game",
        "description": "Игра Алхимик Слов",
        "wait_ms": 3000,
        "interactive": True,  # Особая обработка для игры
    },
    {
        "name": "similar.png",
        "url": f"{BASE_URL}/similar",
        "description": "Поиск похожих слов",
        "wait_ms": 3000,
    },
    {
        "name": "cosine.png",
        "url": f"{BASE_URL}/cosine",
        "description": "Косинусное расстояние",
        "wait_ms": 3000,
    },
    {
        "name": "analogy.png",
        "url": f"{BASE_URL}/analogy",
        "description": "Решение аналогий",
        "wait_ms": 3000,
    },
    {
        "name": "embeddings-2d.png",
        "url": f"{BASE_URL}/embeddings",
        "description": "2D визуализация",
        "wait_ms": 5000,  # Больше времени для визуализации
    },
    {
        "name": "home.png",
        "url": f"{BASE_URL}/",
        "description": "Главная страница",
        "wait_ms": 2000,
    }
]


async def create_screenshot(page, config):
    """Создать скриншот для одной страницы"""
    print(f"\n📸 Создание скриншота: {config['description']}")
    print(f"   URL: {config['url']}")

    # Переходим на страницу
    try:
        await page.goto(config['url'], wait_until="domcontentloaded", timeout=30000)
    except Exception as e:
        print(f"   ⚠️  Ошибка при переходе на страницу: {e}")
        # Пытаемся продолжить

    # Особая обработка для игры
    if config.get("interactive"):
        await play_game_demo(page)

    # Ждем загрузки страницы
    wait_time = config.get("wait_ms", 2000) / 1000
    await asyncio.sleep(wait_time)

    # Создаем скриншот
    screenshot_path = SCREENSHOT_DIR / config["name"]
    await page.screenshot(
        path=str(screenshot_path),
        full_page=False,  # Только видимая область
        scale="device"  # Используем device scale factor
    )

    print(f"   ✅ Сохранено: {screenshot_path}")
    return screenshot_path


async def play_game_demo(page):
    """Демонстрация игры с реальными действиями через API"""
    print("   🎮 Запуск демонстрации игры...")

    try:
        # Ждем загрузки страницы
        await asyncio.sleep(3)

        # Закрываем туториал если он есть
        await page.evaluate("""
            const overlay = document.getElementById('tutorial-overlay');
            if (overlay) overlay.style.display = 'none';
        """)

        # Используем JavaScript для прямого вызова API игры
        result = await page.evaluate("""
            (async () => {
                // Инициализация игры
                const initResponse = await fetch('/api/game/init', {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({
                        start: 'кошка',
                        target: 'собака'
                    })
                });

                if (!initResponse.ok) {
                    return {success: false, error: 'Failed to init game'};
                }

                const gameData = await initResponse.json();
                let current = gameData.start_word;
                const target = gameData.target_word;

                // Выполняем несколько шагов
                const steps = [
                    {word: 'животное', op: '+'},
                    {word: 'домашний', op: '+'}
                ];

                for (let step of steps) {
                    const stepResponse = await fetch('/api/game/step', {
                        method: 'POST',
                        headers: {'Content-Type': 'application/json'},
                        body: JSON.stringify({
                            current: current,
                            operation_word: step.word,
                            operation_type: step.op,
                            target: target
                        })
                    });

                    if (stepResponse.ok) {
                        const stepData = await stepResponse.json();
                        if (stepData.checkpoints && stepData.checkpoints.length > 0) {
                            // Выбираем первый чекпоинт как новое текущее слово
                            current = stepData.checkpoints[0].word;
                        }
                    }
                }

                return {success: true, current: current, target: target};
            })()
        """)

        if result.get('success'):
            print(f"   ✓ Игра проведена: {result.get('current')} ← кошка → собака")
        else:
            print(f"   ⚠️  Ошибка: {result.get('error', 'Unknown error')}")

        # Ждем рендеринга
        await asyncio.sleep(2)

    except Exception as e:
        print(f"   ⚠️  Ошибка при демонстрации игры: {e}")
        import traceback
        traceback.print_exc()
        # Продолжаем даже если что-то не сработало


async def main():
    """Главная функция"""
    print("=" * 60)
    print("🎨 Автоматическое создание скриншотов")
    print("=" * 60)

    # Проверяем, что директория существует
    SCREENSHOT_DIR.mkdir(exist_ok=True)

    # Проверяем доступность приложения
    import urllib.request
    try:
        urllib.request.urlopen(BASE_URL, timeout=5)
    except Exception as e:
        print(f"\n❌ Ошибка: Приложение недоступно по адресу {BASE_URL}")
        print(f"   Убедитесь, что приложение запущено:")
        print(f"   uv run python word_vector_game.py")
        sys.exit(1)

    print(f"\n✅ Приложение доступно по адресу {BASE_URL}")

    async with async_playwright() as p:
        # Запускаем браузер
        browser = await p.chromium.launch(headless=True)

        # Создаем контекст с заданным размером viewport
        context = await browser.new_context(
            viewport=VIEWPORT_SIZE,
            device_scale_factor=2  # Retina display
        )

        page = await context.new_page()

        # Создаем скриншоты
        created_screenshots = []
        for config in SCREENSHOTS:
            try:
                screenshot_path = await create_screenshot(page, config)
                created_screenshots.append(screenshot_path)
            except Exception as e:
                print(f"   ❌ Ошибка при создании скриншота: {e}")
                import traceback
                traceback.print_exc()

        # Закрываем браузер
        await browser.close()

    # Итоги
    print("\n" + "=" * 60)
    print(f"✅ Создано скриншотов: {len(created_screenshots)}/{len(SCREENSHOTS)}")
    print("=" * 60)

    if created_screenshots:
        print("\nСозданные файлы:")
        for path in created_screenshots:
            size_kb = path.stat().st_size / 1024
            print(f"  ✓ {path.name} ({size_kb:.1f} KB)")

    print(f"\n📁 Все скриншоты сохранены в: {SCREENSHOT_DIR.absolute()}")
    print("\n🎉 Готово! Теперь можно закоммитить изменения в Git.")


if __name__ == "__main__":
    asyncio.run(main())
