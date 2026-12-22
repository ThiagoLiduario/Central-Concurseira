package io.github.thiagoliduario.centralconcurseira;

import android.net.Uri;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;

import java.nio.charset.StandardCharsets;

/** Métodos que o app web chama como window.CCNative.* */
final class Bridge {
    private final MainActivity a;

    Bridge(MainActivity a) {
        this.a = a;
    }

    @JavascriptInterface
    public String version() {
        return "1";
    }

    @JavascriptInterface
    public void update(String json) {
        Widgets.save(a, json);
        Widgets.updateAll(a);
    }

    @JavascriptInterface
    public void timer(String json) {
        TimerNotif.apply(a, json);
    }

    @JavascriptInterface
    public void schedule(String json) {
        Lembretes.save(a, json);
    }

    @JavascriptInterface
    public void notifyTest(String title, String body) {
        Lembretes.post(a, title, body, "agora", "");
    }

    @JavascriptInterface
    public void keepAwake(boolean on) {
        a.runOnUiThread(() -> {
            if (on) a.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else a.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        });
    }

    @JavascriptInterface
    public void openUrl(String url) {
        if (url == null || !(url.startsWith("http://") || url.startsWith("https://"))) return;
        a.runOnUiThread(() -> a.openExternal(Uri.parse(url)));
    }

    @JavascriptInterface
    public String saveFile(String name, String text, String mime) {
        try {
            return Files.saveToDownloads(a, name, (text == null ? "" : text).getBytes(StandardCharsets.UTF_8), mime);
        } catch (Exception e) {
            return "Não foi possível salvar: " + e.getMessage();
        }
    }

    @JavascriptInterface
    public void openPdf(String name, String base64) {
        try {
            Files.openShared(a, name, Base64.decode(base64, Base64.DEFAULT), "application/pdf");
        } catch (Exception e) {
            a.toast("Não foi possível abrir o PDF");
        }
    }

    /** Salva uma imagem PNG na galeria (pasta Central Concurseira). */
    @JavascriptInterface
    public String saveImage(String name, String base64) {
        try {
            return Files.saveToGallery(a, name, Base64.decode(base64, Base64.DEFAULT));
        } catch (Exception e) {
            return "Não foi possível salvar: " + e.getMessage();
        }
    }

    /** Compartilha uma ou mais imagens PNG: [{"n": nome, "b": base64}]. */
    @JavascriptInterface
    public void shareImages(String json) {
        try {
            Files.shareImages(a, new JSONArray(json));
        } catch (Exception e) {
            a.toast("Não foi possível compartilhar a imagem");
        }
    }
}
