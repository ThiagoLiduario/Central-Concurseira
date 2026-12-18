package io.github.thiagoliduario.centralconcurseira;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

/** Abre a Central Concurseira (o mesmo app do site) com recursos do Android: widgets, cronômetro e arquivos. */
public class MainActivity extends Activity {
    static final String BASE = "https://thiagoliduario.github.io/Central-Concurseira/";
    private static final int REQ_FILE = 1;
    private static final int REQ_NOTIF = 2;

    private WebView web;
    private ValueCallback<Uri[]> fileCb;
    private String pendingCmd;
    private boolean loaded;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        TimerNotif.channels(this);
        Lembretes.channel(this);
        web = new WebView(this);
        setContentView(web);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setSupportMultipleWindows(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " CCNative/1");

        web.addJavascriptInterface(new Bridge(this), "CCNative");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (isOwn(u)) return false;
                String sc = u.getScheme() == null ? "" : u.getScheme();
                if (sc.equals("blob") || sc.equals("data") || sc.equals("about")) return false;
                openExternal(u);
                return true;
            }

            @Override
            public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) {
                if (!r.isForMainFrame()) return;
                String html = "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
                        + "<body style='font-family:sans-serif;padding:32px;text-align:center;color:#111418'>"
                        + "<h2>Sem conexão</h2><p>Na primeira vez, o app precisa de internet para carregar. Depois funciona offline.</p>"
                        + "<p><a href='" + BASE + "' style='display:inline-block;padding:12px 20px;background:#1d3fd8;color:#fff;border-radius:10px;text-decoration:none'>Tentar de novo</a></p></body></html>";
                v.loadDataWithBaseURL(BASE, html, "text/html", "utf-8", null);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                loaded = true;
                runCmd();
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams p) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, p.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE);
                try {
                    startActivityForResult(Intent.createChooser(i, "Escolher arquivo"), REQ_FILE);
                } catch (ActivityNotFoundException e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
        }

        String hash = readIntent(getIntent());
        web.loadUrl(BASE + (hash != null ? "#" + hash : ""));
    }

    private static boolean isOwn(Uri u) {
        String host = u.getHost() == null ? "" : u.getHost();
        String path = u.getPath() == null ? "" : u.getPath().toLowerCase();
        return "https".equals(u.getScheme()) && host.equalsIgnoreCase("thiagoliduario.github.io")
                && path.startsWith("/central-concurseira");
    }

    void openExternal(Uri u) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, u).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (ActivityNotFoundException e) {
            toast("Nenhum app para abrir este link");
        }
    }

    void toast(String t) {
        runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show());
    }

    private static String clean(String s) {
        return s == null ? null : s.replaceAll("[^a-z]", "");
    }

    /** Lê o pedido de um widget ou notificação: página (hash) e comando (ex.: começar o foco). */
    private String readIntent(Intent i) {
        if (i == null) return null;
        String cmd = clean(i.getStringExtra("cmd"));
        if (cmd != null && !cmd.isEmpty()) pendingCmd = cmd;
        String h = clean(i.getStringExtra("hash"));
        return h == null || h.isEmpty() ? null : h;
    }

    private void runCmd() {
        if (pendingCmd == null || !loaded) return;
        final String c = pendingCmd;
        pendingCmd = null;
        web.postDelayed(() -> web.evaluateJavascript("window.ccCmd&&window.ccCmd('" + c + "')", null), 600);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        String h = readIntent(i);
        if (loaded) {
            if (h != null) web.evaluateJavascript("location.hash='" + h + "'", null);
            runCmd();
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_FILE) {
            if (fileCb == null) return;
            Uri[] r = null;
            if (res == RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    int n = data.getClipData().getItemCount();
                    r = new Uri[n];
                    for (int k = 0; k < n; k++) r[k] = data.getClipData().getItemAt(k).getUri();
                } else if (data.getData() != null) {
                    r = new Uri[]{data.getData()};
                }
            }
            fileCb.onReceiveValue(r);
            fileCb = null;
            return;
        }
        super.onActivityResult(req, res, data);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.resumeTimers();
            if (loaded) web.evaluateJavascript("window.ccCmd&&window.ccCmd('resume')", null);
        }
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
