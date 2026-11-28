# Antigravity Custom Splash & Live New Chat BG

Кастомный экран запуска (чистый чёрный фон + электрик-синяя микро-ASCII анимация по центру) и живой интерактивный фон пустого экрана нового чата для **Google Antigravity 2.0** (Windows, macOS, Linux).

Плагин работает как полностью самостоятельно, так и поверх **Rudex** — и включает встроенную автозащиту, которая сама восстанавливает заставку и фон после обновлений Antigravity или Rudex.

---

## Что внутри

- **Стартовая заставка** (`assets/splash.html`): плавная микро-ASCII анимация по центру экрана на чистом чёрном фоне без лишних кнопок. Пропуск по клику или `Esc` / `Space` / `Enter`.
- **Живой фон нового чата** (`assets/newchat-bg.js`): более тысячи мелких светящихся символов кода с тонкими нейронными цепочками и реакцией на курсор и клики (появляется **только** на пустом стартовом экране нового чата).
- **Автозащита от слёта после обновлений** (`scripts/custom-splash-mcp.js` + `hooks.json`): запускается при старте Antigravity и автоматически возвращает заставку и живой фон после обновлений Rudex или самого Antigravity.

---

## Быстрая установка

### Вариант 1 — Через агента Antigravity (самый простой)

Открой новый чат в Antigravity и отправь сообщение:

```text
https://github.com/dwbidwbitlurp-wq/antigravity-custom-splash Установи этот плагин на Antigravity.
```

### Вариант 2 — Одной командой в терминале

**Windows (PowerShell):**
```powershell
irm https://raw.githubusercontent.com/dwbidwbitlurp-wq/antigravity-custom-splash/main/install.ps1 | iex
```

**macOS / Linux:**
```bash
curl -fsSL https://raw.githubusercontent.com/dwbidwbitlurp-wq/antigravity-custom-splash/main/install.sh | sh
```

*(Node.js заранее ставить не обязательно — установщик использует либо системный `node`, либо встроенный движок самого Antigravity.)*

### Вариант 3 — Вручную через Git

```bash
git clone https://github.com/dwbidwbitlurp-wq/antigravity-custom-splash.git
cd antigravity-custom-splash
node scripts/install.js
```

После установки один раз перезапусти **Antigravity**.

---

## Проверка и удаление

```bash
# Проверить статус установки
node ~/.gemini/config/plugins/custom-splash/scripts/install.js --status

# Удалить плагин и вернуть стандартный экран загрузки
node ~/.gemini/config/plugins/custom-splash/scripts/uninstall.js
```
