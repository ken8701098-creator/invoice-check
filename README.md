# 統一發票對獎

手機用的統一發票對獎網頁：按末 3 碼就知道有沒有中獎，會用語音唸結果，沒網路也能用。
也可以用相機掃 QR Code 或印刷的發票號碼，影像只在手機裡處理，不會上傳。掃描元件：[zxing-wasm](https://github.com/Sec-ant/zxing-wasm)（MIT）、[tesseract.js](https://github.com/naptha/tesseract.js)（Apache-2.0）。
號碼由 GitHub Actions 定時從[財政部稅務入口網](https://invoice.etax.nat.gov.tw/)抓取，兩個來源核對一致才更新。
非官方網頁，領獎前請以財政部公告為準。
