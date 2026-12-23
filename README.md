# Kapadokya Uçuşu

Tarayıcıda çalışan 3B uçuş simülasyonu. Gün doğarken Kapadokya'dan esinlenen bir arazide, balonların ve peribacalarının arasında tek motorlu bir uçak uçurursun. Kurulum ya da derleme gerekmez.

**[Oyunu aç](https://sguven.github.io/kapadokya-ucus-simulasyonu/)**

![Balon turu](docs/tur.png)

| Kokpit | Ana menü |
| --- | --- |
| ![Kokpit](docs/kokpit.png) | ![Menü](docs/menu.png) |

## Uçuşlar

- **Serbest uçuş:** Pistten kalk, istediğin yere git.
- **Balon turu:** 14 halkadan sırayla geç. En iyi süren tarayıcıda saklanır.
- **İniş:** Pistin yaklaşık 3,5 km önünde başla. Alçalma hızı ve pist ortasına uzaklık puanlanır.

## Kumandalar

| Tuş | İşlev |
| --- | --- |
| ↓ / ↑ (S / W) | Burnu kaldır / indir |
| ← / → (A / D) | Sola / sağa yat |
| Q / E | Dümen, yerde dönüş |
| R / F | Gazı aç / kıs |
| G / V | Flap aç / kapat |
| Boşluk | Fren |
| C | Kamera: takip, kokpit, dış |
| P, Esc | Duraklat |
| Enter | Baştan başla |
| M | Ses |

Telefonda ekran kolu ve gaz sürgüsü çıkar. Standart gamepad de desteklenir, ancak gerçek cihazda denenmedi.

**Kalkış:** Gazı sonuna kadar aç, 55 knotta aşağı oku basılı tut. **İniş:** 65-70 knotla yaklaş, piste yaklaşınca gazı kes ve burnu hafifçe kaldır.

## Çalıştırma

ES modülleri `file://` üzerinden açılmadığı için bir yerel sunucu gerekir:

```bash
python3 -m http.server 8080
```

Sonra `http://localhost:8080` adresini aç. Testler için Node.js 22 yeterli:

```bash
npm test
```

## Nasıl çalışıyor

- `js/physics.js`: 120 Hz, altı serbestlik dereceli uçuş modeli. Cessna 172 sınıfı bir uçağın yaklaşık kütle ve kararlılık katsayılarını kullanır; tutunma kaybı, yer etkisi, flap ve iniş takımı yayları dahildir. "Uçuş yardımı" uçağı doğrudan oynatmaz, kumanda yüzeylerini yönetir. Kapatınca tutunma kaybına girebilirsin.
- `js/terrain.js`, `js/course.js`: Arazi ve parkur üretimi.
- `js/world.js`, `js/model.js`: Sahne ve uçak modeli. Bütün geometri kodla üretilir.
- `js/hud.js`, `js/audio.js`, `js/input.js`: Göstergeler, sentezlenen sesler, girişler.
- `test/`: Kalkış, seyir, tutunma kaybı, iniş ve parkurun uçulabilirliğini sınayan testler.

Bu bir oyundur. Arazi gerçek harita verisi değildir ve model uçuş eğitimi için kullanılamaz.

## Lisans

Kod MIT lisanslıdır. [three.js](https://github.com/mrdoob/three.js) MIT, Barlow ve B612 yazı tipleri SIL OFL 1.1 lisanslıdır; metinleri `vendor/` ve `fonts/` içindedir.
