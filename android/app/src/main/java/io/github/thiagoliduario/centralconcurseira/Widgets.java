package io.github.thiagoliduario.centralconcurseira;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.SystemClock;
import android.view.View;
import android.widget.RemoteViews;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Desenha os widgets a partir do resumo que o app web envia (SharedPreferences "cc" / "state"). */
final class Widgets {
    static final String PREF = "cc";
    static final String KEY = "state";
    private static final int[] ROWS = {R.id.r0, R.id.r1, R.id.r2, R.id.r3};
    private static final int[] NAMES = {R.id.n0, R.id.n1, R.id.n2, R.id.n3};
    private static final int[] VALS = {R.id.v0, R.id.v1, R.id.v2, R.id.v3};
    private static final int[] BARS = {R.id.p0, R.id.p1, R.id.p2, R.id.p3};

    private Widgets() {}

    static JSONObject state(Context c) {
        try {
            String s = c.getSharedPreferences(PREF, Context.MODE_PRIVATE).getString(KEY, null);
            return s == null ? null : new JSONObject(s);
        } catch (Exception e) {
            return null;
        }
    }

    static void save(Context c, String json) {
        c.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().putString(KEY, json).apply();
    }

    static String today() {
        return new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
    }

    static boolean fresh(JSONObject s) {
        return s != null && today().equals(s.optString("d"));
    }

    static int color(String hex, int def) {
        try {
            return hex == null || hex.isEmpty() ? def : Color.parseColor(hex);
        } catch (Exception e) {
            return def;
        }
    }

    static PendingIntent open(Context c, String hash, String cmd, int req) {
        Intent i = new Intent(c, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse("cc://open/" + hash + "/" + (cmd == null ? "" : cmd)));
        i.putExtra("hash", hash);
        if (cmd != null) i.putExtra("cmd", cmd);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void updateAll(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        Class<?>[] all = {AgoraWidget.class, HojeWidget.class, RevisoesWidget.class, SemanaWidget.class, ProvaWidget.class};
        for (Class<?> k : all) {
            try {
                int[] ids = m.getAppWidgetIds(new ComponentName(c, k));
                if (ids != null && ids.length > 0) render(c, m, ids, k);
            } catch (Exception ignored) {
            }
        }
    }

    static void render(Context c, AppWidgetManager m, int[] ids, Class<?> k) {
        JSONObject s = state(c);
        RemoteViews v;
        if (k == AgoraWidget.class) v = agora(c, s);
        else if (k == HojeWidget.class) v = hoje(c, s);
        else if (k == RevisoesWidget.class) v = rev(c, s);
        else if (k == SemanaWidget.class) v = semana(c, s);
        else v = prova(c, s);
        for (int id : ids) m.updateAppWidget(id, v);
    }

    private static void tint(RemoteViews v, int id, String method, int color) {
        if (Build.VERSION.SDK_INT >= 31) v.setColorStateList(id, method, ColorStateList.valueOf(color));
    }

    private static RemoteViews agora(Context c, JSONObject s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_agora);
        int acc = color(s == null ? null : s.optString("acc"), 0xFF1D3FD8);
        v.setOnClickPendingIntent(R.id.root, open(c, "agora", null, 1));
        v.setOnClickPendingIntent(R.id.go, open(c, "agora", "start", 2));
        v.setViewVisibility(R.id.chr, View.GONE);
        v.setInt(R.id.bar, "setBackgroundColor", acc);
        tint(v, R.id.go, "setBackgroundTintList", acc);
        if (s == null) {
            v.setTextViewText(R.id.eb, "Central Concurseira");
            v.setTextViewText(R.id.tit, "Abra o app para carregar seu plano");
            v.setTextViewText(R.id.top, "");
            v.setTextViewText(R.id.st, "");
            v.setTextViewText(R.id.go, "Abrir");
            v.setOnClickPendingIntent(R.id.go, open(c, "agora", null, 3));
            return v;
        }
        JSONObject t = s.optJSONObject("timer");
        if (t != null) {
            String mode = t.optString("mode", "foco");
            boolean pz = t.optBoolean("pz");
            boolean pausa = "pausa".equals(mode);
            boolean livre = "livre".equals(mode);
            long now = System.currentTimeMillis();
            long end = t.optLong("end");
            v.setTextViewText(R.id.eb, pausa ? "Pausa" : pz ? "Pausado" : "Em foco agora");
            v.setTextViewText(R.id.tit, t.optString("tit"));
            v.setTextViewText(R.id.top, pausa ? "Levante, beba água e olhe para longe." : t.optString("top"));
            v.setInt(R.id.bar, "setBackgroundColor", color(t.optString("cor"), acc));
            if (!pz && (livre || end > now)) {
                long base = livre
                        ? SystemClock.elapsedRealtime() - (now - t.optLong("start"))
                        : SystemClock.elapsedRealtime() + (end - now);
                v.setViewVisibility(R.id.chr, View.VISIBLE);
                v.setChronometer(R.id.chr, base, null, true);
                v.setChronometerCountDown(R.id.chr, !livre);
                v.setTextViewText(R.id.st, livre ? "cronômetro livre" : "restantes");
            } else if (pz) {
                v.setTextViewText(R.id.st, "Restam " + t.optString("remTxt"));
            } else {
                v.setTextViewText(R.id.st, pausa ? "Pausa encerrada" : "Tempo concluído: registre");
            }
            v.setTextViewText(R.id.go, "Abrir");
            v.setOnClickPendingIntent(R.id.go, open(c, "agora", null, 3));
            return v;
        }
        if (!fresh(s)) {
            v.setTextViewText(R.id.eb, "Novo dia");
            v.setTextViewText(R.id.tit, "Abra o app para montar o plano de hoje");
            v.setTextViewText(R.id.top, "");
            v.setTextViewText(R.id.st, "");
            v.setTextViewText(R.id.go, "Abrir");
            v.setOnClickPendingIntent(R.id.go, open(c, "agora", null, 3));
            return v;
        }
        JSONObject a = s.optJSONObject("agora");
        if (a == null) {
            v.setTextViewText(R.id.eb, "Agora");
            v.setTextViewText(R.id.tit, "Nada planejado agora");
            v.setTextViewText(R.id.top, "");
            v.setTextViewText(R.id.st, "");
            v.setTextViewText(R.id.go, "Abrir");
            v.setOnClickPendingIntent(R.id.go, open(c, "agora", null, 3));
            return v;
        }
        boolean rev = a.optBoolean("rev");
        v.setTextViewText(R.id.eb, a.optString("eb"));
        v.setTextViewText(R.id.tit, a.optString("tit"));
        v.setTextViewText(R.id.top, a.optString("top"));
        v.setTextViewText(R.id.st, a.optString("st"));
        v.setInt(R.id.bar, "setBackgroundColor", color(a.optString("cor"), acc));
        v.setTextViewText(R.id.go, rev ? "Revisar" : "▶ Começar");
        if (rev) v.setOnClickPendingIntent(R.id.go, open(c, "revisoes", null, 4));
        return v;
    }

    private static RemoteViews hoje(Context c, JSONObject s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_hoje);
        v.setOnClickPendingIntent(R.id.root, open(c, "agora", null, 5));
        JSONObject h = s == null ? null : s.optJSONObject("hoje");
        if (!fresh(s) || h == null) {
            v.setTextViewText(R.id.pct, "—");
            v.setProgressBar(R.id.pb, 100, 0, false);
            v.setTextViewText(R.id.l1, "Abra o app");
            v.setTextViewText(R.id.l2, "para atualizar o dia");
            return v;
        }
        int p = Math.max(0, Math.min(100, h.optInt("pct")));
        v.setTextViewText(R.id.pct, p + "%");
        v.setProgressBar(R.id.pb, 100, p, false);
        tint(v, R.id.pb, "setProgressTintList", p >= 100 ? 0xFF00A05A : color(s.optString("acc"), 0xFF1D3FD8));
        v.setTextViewText(R.id.l1, h.optString("l1"));
        v.setTextViewText(R.id.l2, h.optString("l2"));
        return v;
    }

    private static RemoteViews rev(Context c, JSONObject s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_rev);
        v.setOnClickPendingIntent(R.id.root, open(c, "revisoes", null, 6));
        if (!fresh(s)) {
            v.setTextViewText(R.id.n, "—");
            v.setTextViewText(R.id.lab, "revisões");
            return v;
        }
        int n = s.optInt("rev");
        v.setTextViewText(R.id.n, n == 0 ? "✓" : String.valueOf(n));
        v.setTextViewText(R.id.lab, n == 0 ? "revisões em dia" : n == 1 ? "revisão hoje" : "revisões hoje");
        return v;
    }

    private static RemoteViews semana(Context c, JSONObject s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_semana);
        v.setOnClickPendingIntent(R.id.root, open(c, "painel", null, 7));
        JSONObject w = s == null ? null : s.optJSONObject("sem");
        JSONArray ds = w == null ? null : w.optJSONArray("ds");
        v.setTextViewText(R.id.sub, w == null ? "" : w.optString("sub"));
        v.setTextViewText(R.id.hint, w == null ? "Abra o app para carregar a semana" : "Matérias mais atrasadas");
        for (int i = 0; i < ROWS.length; i++) {
            JSONObject r = ds == null ? null : ds.optJSONObject(i);
            if (r == null) {
                v.setViewVisibility(ROWS[i], View.GONE);
                continue;
            }
            v.setViewVisibility(ROWS[i], View.VISIBLE);
            v.setTextViewText(NAMES[i], r.optString("n"));
            v.setTextViewText(VALS[i], r.optString("v"));
            v.setProgressBar(BARS[i], 100, Math.max(0, Math.min(100, r.optInt("p"))), false);
            tint(v, BARS[i], "setProgressTintList", color(r.optString("c"), 0xFF1D3FD8));
        }
        return v;
    }

    private static RemoteViews prova(Context c, JSONObject s) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.w_prova);
        v.setOnClickPendingIntent(R.id.root, open(c, "ajustes", null, 8));
        JSONObject p = s == null ? null : s.optJSONObject("prova");
        if (p == null) {
            v.setTextViewText(R.id.n, "?");
            v.setTextViewText(R.id.lab, "Defina a data da prova");
            v.setTextViewText(R.id.fase, "em Ajustes");
            return v;
        }
        long dias = p.optLong("dias");
        String d = p.optString("data");
        if (!d.isEmpty()) {
            try {
                SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
                long ms = f.parse(d).getTime() - f.parse(today()).getTime();
                dias = Math.max(0, Math.round(ms / 86400000.0));
            } catch (Exception ignored) {
            }
        }
        v.setTextViewText(R.id.n, String.valueOf(dias));
        v.setTextViewText(R.id.lab, dias == 0 ? "a prova é hoje" : dias == 1 ? "dia para a prova" : "dias para a prova");
        String fase = dias <= 14 ? "Revisão final" : dias <= 60 ? "Reta final" : p.optString("fase");
        v.setTextViewText(R.id.fase, fase);
        return v;
    }
}
