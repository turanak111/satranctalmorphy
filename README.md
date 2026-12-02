# Tal Akademisi

Chess.com rapid 1450 → 1600 hedefli, saldırı odaklı satranç antrenmanı. Önce Morphy (hızlı gelişim, açık hatlar, ortada kalan şah), sonra Tal (rok yapmış şaha saldırı, fedalar).

**Canlı site:** https://turanak111.github.io/satranctalmorphy/

## İçinde ne var
- **Bugün:** günde 25 dakikalık döngü. Isınma, haftanın motifi, ustanın hamlesini bul, açılış drili.
- **Saldırı Kalıpları:** 14 motif, Lichess bulmaca veritabanından 710 bulmaca, aralıklı tekrar.
- **Açılışlar:** 9 saldırı açılışı. Her biri için saldırı haritası (hedef kareler, oklar, piyon kırılmaları), hatlar, dril ve "planı bul" testi.
- **Ustaların Oyunları:** Morphy, Tal ve açılış örnek oyunları, Türkçe yorumlar ve tahmin modu.
- **Koç:** chess.com PGN'ini yapıştırıp oyunu tahtada gez. Yapay zekâ yorumu yalnızca sayfa claude.ai'de açıldığında çalışır.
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
