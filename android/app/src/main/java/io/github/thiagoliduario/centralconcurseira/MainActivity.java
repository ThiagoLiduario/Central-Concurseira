package io.github.thiagoliduario.centralconcurseira;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.OpenableColumns;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;

/** Abre a Central Concurseira (o mesmo app do site) com recursos do Android: widgets, cronômetro e arquivos. */
public class MainActivity extends Activity {
    static final String BASE = "https://centralconcurseira.com.br/";
    private static final int REQ_FILE = 1;
    private static final int REQ_NOTIF = 2;

    private static final int MAX_SHARE = 20 * 1024 * 1024;

    private WebView web;
    private FrameLayout box;
    private String pendingAuth;
    private volatile String share;
    private ValueCallback<Uri[]> fileCb;
    private String pendingCmd;
    private boolean loaded;

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        TimerNotif.channels(this);
        Lembretes.channel(this);
        web = new WebView(this);
        box = new FrameLayout(this);
        box.setBackgroundColor(getColor(R.color.app_bg));
        box.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(box);
        // Do Android 15 em diante o app ocupa a tela toda: reserva o espaço das barras e do teclado.
        if (Build.VERSION.SDK_INT >= 35) {
            box.setOnApplyWindowInsetsListener((v, in) -> {
                Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        }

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
                        + "<p><a href='" + BASE + "' style='display:inline-block;padding:12px 20px;background:#2440a0;color:#fff;border-radius:10px;text-decoration:none'>Tentar de novo</a></p></body></html>";
                v.loadDataWithBaseURL(BASE, html, "text/html", "utf-8", null);
            }

            @Override
            public void onPageFinished(WebView v, String url) {
                loaded = true;
                runCmd();
                runPending();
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
        if (!"https".equals(u.getScheme())) return false;
        return host.equalsIgnoreCase("centralconcurseira.com.br") || host.equalsIgnoreCase("www.centralconcurseira.com.br")
                || (host.equalsIgnoreCase("thiagoliduario.github.io") && path.startsWith("/central-concurseira"));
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

    /** Cores das barras do sistema iguais às do tema escolhido no app. */
    void bars(String hex, boolean dark) {
        final int cor;
        try {
            cor = Color.parseColor(hex);
        } catch (Exception e) {
            return;
        }
        runOnUiThread(() -> {
            box.setBackgroundColor(cor);
            if (Build.VERSION.SDK_INT < 35) {
                getWindow().setStatusBarColor(cor);
                getWindow().setNavigationBarColor(cor);
            }
            if (Build.VERSION.SDK_INT >= 30) {
                WindowInsetsController c = getWindow().getInsetsController();
                int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
                if (c != null) c.setSystemBarsAppearance(dark ? 0 : m, m);
            } else {
                View d = getWindow().getDecorView();
                d.setSystemUiVisibility(dark ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            }
        });
    }

    /** Entrega ao app web o que chegou de fora: volta do login ou conteúdo compartilhado. */
    private void runPending() {
        if (!loaded) return;
        if (pendingAuth != null) {
            final String u = JSONObject.quote(pendingAuth);
            pendingAuth = null;
            web.postDelayed(() -> web.evaluateJavascript("window.ccAuth&&window.ccAuth(" + u + ")", null), 500);
        }
        if (share != null) {
            web.postDelayed(() -> web.evaluateJavascript("window.ccShare&&window.ccShare(CCNative.takeShare())", null), 700);
        }
    }

    String takeShare() {
        String s = share;
        share = null;
        return s == null ? "{}" : s;
    }

    @SuppressWarnings("deprecation")
    private void readShare(Intent i) {
        final String text = i.getStringExtra(Intent.EXTRA_TEXT);
        final String title = i.getStringExtra(Intent.EXTRA_SUBJECT);
        final Uri u = i.getParcelableExtra(Intent.EXTRA_STREAM);
        final String mime = i.getType() == null ? "" : i.getType();
        new Thread(() -> {
            try {
                JSONObject o = new JSONObject();
                o.put("text", text == null ? "" : text);
                o.put("title", title == null ? "" : title);
                if (u != null && "content".equals(u.getScheme())) {
                    ByteArrayOutputStream b = new ByteArrayOutputStream();
                    try (InputStream in = getContentResolver().openInputStream(u)) {
                        byte[] buf = new byte[65536];
                        int n;
                        while (in != null && (n = in.read(buf)) > 0) {
                            b.write(buf, 0, n);
                            if (b.size() > MAX_SHARE) {
                                toast("Arquivo grande demais: o limite é 20 MB");
                                return;
                            }
                        }
                    }
                    String m = getContentResolver().getType(u);
                    JSONObject f = new JSONObject();
                    f.put("n", fileName(u));
                    f.put("m", m == null ? mime : m);
                    f.put("b", Base64.encodeToString(b.toByteArray(), Base64.NO_WRAP));
                    o.put("files", new JSONArray().put(f));
                }
                share = o.toString();
                runOnUiThread(this::runPending);
            } catch (Exception | OutOfMemoryError e) {
                toast("Não foi possível receber o conteúdo");
            }
        }).start();
    }

    private String fileName(Uri u) {
        try (Cursor c = getContentResolver().query(u, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception ignored) {
        }
        return "arquivo";
    }

    private static String clean(String s) {
        return s == null ? null : s.replaceAll("[^a-z]", "");
    }

    /** Lê o pedido de um widget ou notificação: página (hash) e comando (ex.: começar o foco). */
    private String readIntent(Intent i) {
        if (i == null) return null;
        // reabrir pela lista de recentes repete a intenção antiga: ignora
        boolean velho = (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        Uri d = i.getData();
        if (!velho && Intent.ACTION_VIEW.equals(i.getAction()) && d != null && "centralconcurseira".equals(d.getScheme())) {
            pendingAuth = d.toString();
            return null;
        }
        if (!velho && Intent.ACTION_SEND.equals(i.getAction())) {
            readShare(i);
            return null;
        }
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
            runPending();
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
        if (web == null || !loaded) {
            super.onBackPressed();
            return;
        }
        // primeiro fecha janela ou menu aberto; na tela Agora, sai do app
        web.evaluateJavascript("window.ccBack?window.ccBack():''", r -> {
            if (r != null && r.contains("ok")) return;
            if (r != null && r.contains("sair")) finish();
            else if (web.canGoBack()) web.goBack();
            else finish();
        });
    }

    @Override
    protected void onDestroy() {
        if (web != null) web.destroy();
        super.onDestroy();
    }
}
