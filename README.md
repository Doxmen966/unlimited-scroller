# Unlimited Scroller

Ein endloser Feed mit Kuriositäten und Rätseln für den eigenen Server, als ruhige Alternative zu Instagram.

**Stand:** Grundgerüst. Die App startet, speichert Daten dauerhaft und lässt sich über Unraid aktualisieren. Der Feed selbst folgt.

## Auf Unraid installieren

1. In Unraid oben rechts das Terminal öffnen und die Vorlage laden:

   ```sh
   wget -O /boot/config/plugins/dockerMan/templates-user/my-unlimited-scroller.xml \
     https://raw.githubusercontent.com/Doxmen966/unlimited-scroller/main/unraid/unlimited-scroller.xml
   ```

2. Im Tab **Docker** auf **Add Container** klicken und unter **Template** den Eintrag `unlimited-scroller` wählen.
3. Port und Datenordner sind ausgefüllt. Mit **Apply** starten.
4. Die App läuft unter `http://<IP-des-Unraid>:8585`.

Die App hat noch keine Anmeldung. Bitte nur im Heimnetz verwenden und den Port nicht im Router freigeben.

## Aktualisieren

Jede Änderung auf `main`, die mehr als die Dokumentation betrifft, baut automatisch ein neues Image. Im Tab **Docker** zeigt **Check for Updates** es an, **apply update** installiert es. Die Daten in `/mnt/user/appdata/unlimited-scroller` bleiben dabei erhalten.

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
| `DATA_DIR` | `/data`           | Ordner der Datenbank |

## Lizenz

[MIT](LICENSE)
