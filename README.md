# Tal Akademisi

Chess.com rapid 1450 → 1600 hedefli, saldırı odaklı satranç antrenmanı. Önce Morphy (hızlı gelişim, açık hatlar, ortada kalan şah), sonra Tal (rok yapmış şaha saldırı, fedalar).

**Canlı site:** https://turanak111.github.io/satranctalmorphy/

## İçinde ne var
- **Bugün:** günde 25 dakikalık döngü. Isınma, haftanın motifi, ustanın hamlesini bul, açılış drili.
- **Saldırı Kalıpları:** 14 motif, Lichess bulmaca veritabanından 710 bulmaca, aralıklı tekrar.
- **Açılışlar:** 9 saldırı açılışı. Her biri için saldırı haritası (hedef kareler, oklar, piyon kırılmaları), hatlar, dril ve "planı bul" testi.
- **Ustaların Oyunları:** Morphy, Tal ve açılış örnek oyunları, Türkçe yorumlar ve tahmin modu.
- **Koç:** chess.com PGN'ini yapıştırıp oyunu tahtada gez. Yapay zekâ yorumu (Claude) için Koç sayfasına kendi Anthropic API anahtarını gir. Anahtar yalnızca o tarayıcının yerel deposunda durur, koda ve yedek dosyasına girmez. Koçla sohbet edebilirsin: tahmin modunda ve bulmacada yanlış hamleden sonra neden öyle düşündüğünü yazarsın, koç cevap verir, sen itiraz edersin. Kendi oyununda da tahtadaki konumu sorabilirsin. Koç hatları chess.js ile kurallara göre kontrol eder (motor değildir). claude.ai'deki kopyada anahtar gerekmez, Claude hesabınla çalışır.
- **Motor:** Stockfish 19 tarayıcıda çalışır. Tahmin modunda ve bulmacalarda yanlış hamleni ustanın hamlesiyle puanlar; koç da hatları ona sorar. Koç sayfasındaki oyununda tahtadaki konumu değerlendirir.
- **Bota karşı oyna:** her açılış sayfasında. Bot önce repertuvar hatlarından birini izler, sonra Stockfish'in güç sınırıyla (1320–1800, varsayılan 1400) oynar. Repertuvardan çıkınca uyarır; oyun bitince koça analiz ettirebilirsin.
- **Deneme tahtası:** her tahtanın altında. O anki konumdan iki tarafı da serbestçe oynatırsın, hamleleri yazarak da oynayabilirsin; motor ve koç bu konumu görür.
- **12 Hafta:** 1–6 Morphy dönemi, 7–12 Tal dönemi; puan grafiği, hata günlüğü, yedek alma.

İlerleme tarayıcının yerel deposunda tutulur. Telefonda "Ana ekrana ekle" ile uygulama gibi açılır.

## Veriyi yeniden üretmek
`tools/` içindeki betikler Node 22 ve chess.js 0.10.3 ister (`cd tools && npm i chess.js@0.10.3`).
- `build-puzzles.mjs`: Lichess bulmaca dosyasından (`lichess_db_puzzle.csv.zst`) kovaları seçer.
- `extract-games.mjs`: PGN Mentor arşivlerinden oyunları çıkarır.
- `validate.mjs`: bütün bulmacaları, oyunları, hatları ve haritaları chess.js ile oynatıp doğrular, `data/games.json` üretir.

## Kaynaklar ve lisanslar
- Bulmacalar: [Lichess bulmaca veritabanı](https://database.lichess.org/#puzzles), CC0.
- Oyun kayıtları: [PGN Mentor](https://www.pgnmentor.com/).
- Taş çizimleri: Colin M.L. Burnett (cburnett), GPLv2+.
- Kurallar: [chess.js](https://github.com/jhlywa/chess.js) 0.10.3, BSD-2.
- Motor: [Stockfish](https://stockfishchess.org/) 19, tarayıcı sürümü [Stockfish.js](https://github.com/nmrugg/stockfish.js) (npm `stockfish` 19.0.1), GPL-3.0. `vendor/stockfish/` içinde lite tek iş parçacıklı WASM sürümü ve yedek asm.js sürümü değiştirilmeden duruyor; lisans metni `vendor/stockfish/COPYING.txt`, kaynak kodu yukarıdaki bağlantılarda.
- Koç: [Anthropic TypeScript SDK](https://github.com/anthropics/anthropic-sdk-typescript), MIT; `tools/anthropic-entry.mjs` ile esbuild kullanılarak `vendor/anthropic-sdk.js` olarak paketlendi.
