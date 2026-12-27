Beonity Browser 3.1 (Portable & ESU)

Modern, könnyűsúlyú, Electron-alapú asztali böngésző hordozható (portable) móddal és kiterjesztett biztonsági frissítési (ESU) követéssel.

A Beonity Browser a korábbi Bence Internet és Bence Internet Pro Edition projektek közvetlen utódja.

Főbb jellemzők

Hordozható mód (portable-data): Minden profiladat, beállítás és mentett süti közvetlenül a futtatható fájl melletti portable-data mappában tárolódik – nem szemeteli tele a rendszer AppData mappáját.

Sütimentés és visszaállítás: A munkamenet sütijei biztonságosan mentésre kerülnek a portable-data/cookies/ mappába.

Privát (inkognitó) mód: Elkülönített partíción futó privát fülek.

Letöltéskezelő & Némítás: Beépített letöltéskezelés és laponkénti hangnémítás.

Testreszabható megjelenés: Sötét és világos mód, letisztult felület rejtett görgetősávval és 3.1-es jelvénnyel.

ESU (Extended Security Updates) előkészítés: Átlátható kiadási és javítási csomagkövetés.

Projektfelépítés

beonity-browser/
├── main.js          # Electron főfolyamat (portable-data, ablakok, sütik, letöltések)
├── renderer.js      # Felületi logika és böngészőfunkciók
├── index.html       # Alapértelmezett 3.1-es felhasználói felület
├── index-nye.html   # Alternatív (szezonális) felület
├── package.json     # Függőségek és portable build konfiguráció
└── README.md        # Ez a leírás


Futtatás fejlesztői módban

Előfeltétel: Node.js és npm.

npm install
npm start


Portable .exe készítése

A hordozható Windows kiadás legyártása az electron-builder segítségével történik:

set CSC_IDENTITY_AUTO_DISCOVERY=false && npm run dist:portable


A kész fájl a dist/ mappában jön létre (pl. Beonity-Browser-3.1.0-Portable.exe).

Tipp: A node_modules/, dist/, portable-data/ és cookies/ mappákat ne töltsd fel a Git repóba – ezeket zárd ki a .gitignore fájlban. A kész .exe kiadásokat a GitHub Releases fülön érdemes közzétenni.

Verzió és előzmények

Aktuális verzió: 3.1.0 (Portable / ESU vonal)

Korábbi projektek: Bence Internet, Bence Internet Pro Edition (archiválva)

Készítette: Bence
