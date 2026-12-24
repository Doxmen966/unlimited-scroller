# Unlimited Scroller

Ein endloser Feed mit Kuriositäten und Rätseln für den eigenen Server, als ruhige Alternative zu Instagram.

- Eine Karte pro Bildschirm, jede mit Link zum Original
- „Mehr dazu“ klappt weitere Absätze aus dem Original auf
- Bilder lassen sich antippen und mit zwei Fingern vergrößern
- Jede vierte Karte ist ein Rätsel, von Hauptstädten über Zahlenreihen bis zum Buchstabensalat, die Auflösung erklärt mehr dazu
- „Gefällt mir“ und „Weniger“ steuern die Themen, etwa jede fünfte Karte kommt trotzdem von woanders
- Nach acht Karten schlägt die App eine Pause vor, der Abstand ist einstellbar
- Ab und zu ein kurzes Video von Terra X oder Planet Wissen, das direkt auf der Karte läuft, oder eines aus ausgewählten YouTube-Kanälen, das in YouTube öffnet. Alles startet erst nach einem Tipp, jede Quelle ist einzeln abschaltbar
- Aktuelle Meldungen aus der Wissenschaft von heise online und der Europäischen Südsternwarte (ESO), ebenfalls abschaltbar
- 31 Kategorien zum An- und Abschalten, von Weltraum und Dinosauriern über Kunst, Musik und Sport bis zu ungelösten Rätseln und Irrtümern
- Rätselarten einzeln abschaltbar: Logik, Zahlen, Wörter, Flaggen, Länder, „Was war zuerst?“ sowie Kunst, Bücher und Elemente
- Profile ohne Passwort, jedes mit eigenen Likes, Kategorien und gesehenen Karten

## Auf Unraid installieren

1. In Unraid oben rechts das Terminal öffnen und die Vorlage laden:

   ```sh
   wget -O /boot/config/plugins/dockerMan/templates-user/my-unlimited-scroller.xml \
     https://raw.githubusercontent.com/Doxmen966/unlimited-scroller/main/unraid/unlimited-scroller.xml
   ```

2. Im Tab **Docker** auf **Add Container** klicken und unter **Template** den Eintrag `unlimited-scroller` wählen.
3. Port und Datenordner sind ausgefüllt. Mit **Apply** starten.
4. Die App läuft unter `http://<IP-des-Unraid>:8585`.

Die App hat noch keine Anmeldung, auch Profile sind nicht geschützt. Bitte nur im Heimnetz verwenden und den Port nicht im Router freigeben.

## Auf dem Handy installieren

Die App braucht dafür eine HTTPS-Adresse, zum Beispiel über `tailscale serve`. In Brave oder Chrome auf Android die Adresse öffnen, dann **Menü ⋮ → Zum Startbildschirm hinzufügen → Installieren**. Danach startet sie im Vollbild.

Öffnen YouTube-Karten in Brave statt in der YouTube-App, in Brave unter **Einstellungen → Media** die Option zum Öffnen von YouTube-Links in Brave ausschalten.

## Woher die Karten kommen

| Quelle | Wofür |
| ------ | ----- |
| „Schon gewusst?“ der deutschen Wikipedia | Kuriositäten, ab 2008 und laufend neu |
| Kategorien der Wikipedia wie „Moderne Sage“, „Rekord“ oder „Paradoxon“ | Kurioses, Redewendungen, Psychologie |
| Exzellente und lesenswerte Artikel, dazu weltweit viel beachtete Themen | Faktenkarten |
| Ausgewählte Jahrestage der Wikipedia | „Heute vor … Jahren“ |
| Wikidata, Flaggen und Gemälde aus Wikimedia Commons | Quiz und Schätzfragen, dazu selbst berechnete Zahlen- und Logikrätsel |
| Clips von Terra X auf Wikimedia Commons, die ein deutscher Wikipedia-Artikel zeigt (CC BY oder CC BY-SA) | Videos in der App |
| Freie Clips von Planet Wissen (CC-Lizenz im Abspann) | Videos in der App |
| Öffentliche Feeds ausgewählter YouTube-Kanäle, Liste in `public/topics.js` | Karten, die in YouTube öffnen |
| Feed „heise online Wissen“ | Überschrift und Anriss mit Link, ohne Bild, wie es die [Bedingungen von heise](https://www.heise.de/news-extern/news.html) erlauben |
| Meldungen und „Bild der Woche“ der ESO, [CC BY 4.0](https://www.eso.org/public/outreach/copyright/) | Karten zum Weltraum |

Keine KI schreibt oder ändert Texte. Die App kürzt nur an Satzgrenzen und lässt Klammern mit Lautschrift weg. Nennt Wikidata zu einer Frage widersprüchliche Werte, entsteht kein Rätsel daraus. Falsche Karten blendet das Warndreieck im eigenen Profil aus.

Der Server prüft alle 15 Minuten den Vorrat und lädt nach. Beim ersten Start dauert es bis zu einer Stunde, bis alle Kategorien gefüllt sind. Likes, Gemerktes und Gesehenes bleiben in der Datenbank auf dem eigenen Server. Der Server ruft nur Wikipedia, Wikidata, Wikimedia Commons, Planet Wissen, YouTube, heise online und die ESO ab. Das Handy selbst verbindet sich erst dann nach außen, wenn du ein Video startest oder einen Link öffnest.

## Aktualisieren

Jede Änderung auf `main`, die mehr als die Dokumentation betrifft, baut automatisch ein neues Image. Im Tab **Docker** zeigt **Check for Updates** es an, **apply update** installiert es. Die Daten in `/mnt/user/appdata/unlimited-scroller` bleiben dabei erhalten.

Steht dort **not available**, oben rechts **Advanced View** einschalten und beim Container **force update** wählen.

**Zurück zu einer älteren Version:** Im Container unter **Repository** statt `latest` eine Version aus der [Image-Liste](https://github.com/Doxmen966/unlimited-scroller/pkgs/container/unlimited-scroller) eintragen. Hat das Update das Datenformat geändert, startet die ältere Version nicht und lässt die Daten unberührt.

## Entwickeln

Benötigt Node.js 26, keine weiteren Pakete.

```sh
npm start   # http://localhost:8080, Daten in ./data
npm test
```

| Variable   | Standard im Image | Bedeutung            |
| ---------- | ----------------- | -------------------- |
| `PORT`     | `8080`            | Port im Container    |
| `DATA_DIR` | `/data`           | Ordner für Datenbank und Bilder |
| `CONTACT`  | leer              | Freiwillige Kontaktangabe (E-Mail oder Webseite), die bei Abrufen an Wikimedia mitgeschickt wird |

## Lizenz

[MIT](LICENSE). Die Schriften in `public/fonts` stehen unter der SIL Open Font License. Texte und Bilder der Karten haben eigene Lizenzen, die auf jeder Karte stehen.
