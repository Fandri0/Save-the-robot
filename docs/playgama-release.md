# Сборка для Playgama

Официальный @playgama/bridge версии 2.5.1 зафиксирован в package-lock.json.

- npm run dev:playgama — локальная разработка на 5181.
- npm run build:playgama — TypeScript и сборка в dist-playgama.
- npm run preview:playgama — просмотр сборки на 5182.
- npm run build — прежняя сборка для Яндекс Игр в dist.

В архив Playgama включается содержимое dist-playgama, с index.html и playgama-bridge-config.json в корне.

Магазин предлагает 50 монет за засчитанный rewarded-просмотр. Награда и её двухминутный перерыв определяются src/economy.ts. Периодичность межуровневой рекламы контролируется SDK и платформой.

Тестовые события SDK не подтверждают настоящую рекламную монетизацию. Для неё нужны принятый проект в кабинете Playgama и разрешение платформы на показы. Демонстрационный ролик в локальной среде не должен начислять монеты.

MCP Playgama подключён. Черновик Save the Robot: cmxapjoev0z04il0h2v7k2yqb. Поддерживаемые языки — английский и русский, резервный язык — английский; язык берётся из Bridge.

Договор и доступность выплат для страны и статуса владельца подтверждаются Playgama отдельно. Сборка загружена в черновик. Публичная квалификация требует отдельного подтверждения владельца.

Проверки 5 декабря 2026

- TypeScript, обычная и Playgama production-сборки прошли.
- Настоящий Bridge 2.5.0 в локальном production-просмотре запускает игру. Его платформа определяется как mock, рекламная кнопка скрыта, ошибок JavaScript нет. Скриншот: artwork/playgama-qa/production-start.png.
- Изолированная браузерная проверка подставным SDK: дублированная награда, закрытие без награды, ошибка, восстановление баланса/таймера, независимые пауза и звук, закрытие межуровневой рекламы. Отчёт: docs/playgama-sdk-verification.json.
- Обычная версия: браузерные игровые попытки на уровнях 1 и 2, мышь и касание, победа, проигрыш, повтор, переход и сохранение; отдельная проверка тестовых событий Яндекс SDK прошла.
- Настоящие рекламные показы, доход, доступ к выплатам и приём игры площадкой пока не проверены.

Официальные источники

- https://wiki.playgama.com/playgama/bridge-sdk/api
- https://wiki.playgama.com/playgama/bridge-sdk/api/advertisement
- https://wiki.playgama.com/playgama/bridge-sdk/api/advertisement/rewarded
- https://wiki.playgama.com/playgama/bridge-sdk/config

Загрузка сборки со звуком 5 декабря 2026

- Архив: releases/save-the-robot-playgama-20261205-audio.zip; 37 файлов, 27 875 565 байт ZIP. SHA-256 и версия: releases/latest-playgama-build.json.
- Загруженный архив: cmxasbl8h11kzil0h5cf8v0mw, save-the-robot-2026.12.05-audio.
- Playgama: распаковка DONE, проверка PASSED, Bridge FOUND, версия 2.5.1, движок javascript.
- QA Tool: https://developer.playgama.com/qa-tool/cmxasbl8h11kzil0h5cf8v0mw
- Реальный Bridge в production-просмотре, EN/RU/fallback, порядок старта, сохранения и подставные рекламные события проверены. Размеры 1080×830, 390×844, 844×390, 600×600 и 320×568 проходят проверки поля, кнопок и отсутствия прокрутки.
- Пользователь подтвердил работу звука. Контрольный прогон музыки, эффектов, пауз, сохранения mute, мыши и касаний прошёл.
- Публичной страницы пока нет. Квалификация разрешена сервером; прямая модерация пока закрыта (MODERATION_UNAVAILABLE).
- Реальные рекламные показы, физические телефоны и полная матрица браузеров не проверены. Номера непроверенных требований и ограничения: docs/playgama-preupload-2026-12-05.json.
- События progression и performance_sample в эту сборку не добавлены; версия для отчётов ошибок устанавливается до initialize.

Исправление рекламы в QA Tool 5 декабря 2026

- Причина отсутствия кнопки: src/playgama.ts исключал QA_TOOL из рекламного адаптера вместе с MOCK/STANDALONE. Магазин скрывал блок рекламы, получая available=false независимо от isRewardedSupported.
- В версии 2026.12.05-qa-ads QA_TOOL разрешён. Поддержка rewarded по-прежнему проверяется через isRewardedSupported; локальные MOCK/STANDALONE остаются заблокированы.
- Проверка node --test tools/check-playgama-qa.mjs: до исправления два сценария QA_TOOL падали; после исправления проходят все 8 сценариев (QA/Playgama, rewarded/interstitial, неподдерживаемая реклама и локальная имитация).
- npm run build и npm run build:playgama прошли. Архив releases/save-the-robot-playgama-20261205-qa-ads.zip проверен на целостность, размер, структуру, порядок скриптов, конфигурацию и локальные ссылки ресурсов.
- Свежая браузерная проверка не выполнена: browser access host unavailable. Реальный показ и начисление монет на платформе не подтверждены. Предыдущие браузерные отчёты относятся к старой версии.
- Текущие требования сопоставлены по номерам с прежним отчётом; новых пунктов нет. Ограничения и непроверенные пункты: docs/playgama-preupload-2026-12-05-qa-ads.json.
- После явного согласия пользователя ZIP отправлен в Playgama/S3 (HTTP 200), загрузка подтверждена, распаковка DONE. Архив cmxasr91111zmil0hdpiwibka; QA: https://developer.playgama.com/qa-tool/cmxasr91111zmil0hdpiwibka. Прежняя ссылка открывает старую версию.
- Проверка Playgama завершена: PASSED, Bridge FOUND, версия 2.5.1. Отчёт: docs/playgama-upload-2026-12-05-qa-ads.json.
