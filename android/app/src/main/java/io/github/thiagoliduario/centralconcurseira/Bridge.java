package io.github.thiagoliduario.centralconcurseira;

import android.app.AlarmManager;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.util.Base64;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;

import org.json.JSONArray;
import org.json.JSONObject;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/** Métodos que o app web chama como window.CCNative.* */
final class Bridge {
    private final MainActivity a;

    Bridge(MainActivity a) {
        this.a = a;
    }

    @JavascriptInterface
    public String version() {
        return "2";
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

    @JavascriptInterface
    public void bars(String hex, boolean dark) {
        a.bars(hex, dark);
    }

    @JavascriptInterface
    public String takeShare() {
        return a.takeShare();
    }

    @JavascriptInterface
    public void copy(String text) {
        ClipboardManager m = (ClipboardManager) a.getSystemService(Context.CLIPBOARD_SERVICE);
        if (m != null) m.setPrimaryClip(ClipData.newPlainText("Central Concurseira", text == null ? "" : text));
    }

    /** Apps da tela inicial, para a pessoa escolher o que abrir em cada tipo de bloco: [{"p": pacote, "n": nome}]. */
    @JavascriptInterface
    public String listApps() {
        JSONArray out = new JSONArray();
        try {
            PackageManager pm = a.getPackageManager();
            List<ResolveInfo> l = pm.queryIntentActivities(new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0);
            List<String[]> v = new ArrayList<>();
            Set<String> seen = new HashSet<>();
            for (ResolveInfo r : l) {
                String p = r.activityInfo.packageName;
                if (p.equals(a.getPackageName()) || !seen.add(p)) continue;
                v.add(new String[]{p, String.valueOf(r.loadLabel(pm))});
            }
            Collections.sort(v, (x, y) -> x[1].compareToIgnoreCase(y[1]));
            for (String[] x : v) out.put(new JSONObject().put("p", x[0]).put("n", x[1]));
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    @JavascriptInterface
    public boolean openApp(String pkg) {
        Intent i = pkg == null ? null : a.getPackageManager().getLaunchIntentForPackage(pkg);
        if (i == null) return false;
        a.runOnUiThread(() -> {
            try {
                a.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            } catch (Exception e) {
                a.toast("Não foi possível abrir o aplicativo");
            }
        });
        return true;
    }

    /** O aviso de fim de bloco pode sair na hora exata? */
    @JavascriptInterface
    public boolean exactOk() {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager m = (AlarmManager) a.getSystemService(Context.ALARM_SERVICE);
        return m == null || m.canScheduleExactAlarms();
    }

    @JavascriptInterface
    public void askExact() {
        if (Build.VERSION.SDK_INT < 31) return;
        a.runOnUiThread(() -> {
            try {
                a.startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + a.getPackageName())));
            } catch (Exception ignored) {
            }
        });
    }
}
