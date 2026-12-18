package io.github.thiagoliduario.centralconcurseira;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lembretes de estudo. O app web monta a agenda dos próximos dias (texto, horário e condição) e o
 * Android dispara na hora certa. No disparo, confere o andamento real (o que já foi estudado hoje,
 * a meta, as revisões, foco em andamento) e preenche os números do momento.
 */
final class Lembretes {
    static final String KEY = "agenda";
    static final String CH = "lembretes";
    static final String ACTION = "io.github.thiagoliduario.centralconcurseira.LEMBRETE";
    static final int ID = 3;
    private static final int REQ = 21;

    private Lembretes() {}

    static void channel(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(CH, "Lembretes de estudo", NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Lembretes conforme seu plano e seu andamento");
        nm.createNotificationChannel(ch);
    }

    static void save(Context c, String json) {
        c.getSharedPreferences(Widgets.PREF, Context.MODE_PRIVATE).edit().putString(KEY, json == null ? "[]" : json).apply();
        reschedule(c);
    }

    private static JSONArray list(Context c) {
        try {
            return new JSONArray(c.getSharedPreferences(Widgets.PREF, Context.MODE_PRIVATE).getString(KEY, "[]"));
        } catch (Exception e) {
            return new JSONArray();
        }
    }

    private static PendingIntent pi(Context c) {
        Intent i = new Intent(c, AlarmReceiver.class);
        i.setAction(ACTION);
        return PendingIntent.getBroadcast(c, REQ, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void reschedule(Context c) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (am == null) return;
        PendingIntent p = pi(c);
        am.cancel(p);
        JSONArray a = list(c);
        long now = System.currentTimeMillis();
        long next = Long.MAX_VALUE;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at");
            if (at > now - 60000 && at < next) next = at;
        }
        if (next == Long.MAX_VALUE) return;
        if (next < now + 1000) next = now + 1000;
        try {
            if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, p);
            } else {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, p);
            }
        } catch (SecurityException e) {
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next, p);
        }
    }

    /** Chamado pelo alarme: envia o lembrete que venceu (se ainda fizer sentido) e agenda o próximo. */
    static void fire(Context c) {
        JSONArray a = list(c);
        long now = System.currentTimeMillis();
        JSONArray keep = new JSONArray();
        JSONObject due = null;
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o == null) continue;
            long at = o.optLong("at");
            if (at <= now + 60000) {
                if (at >= now - 20 * 60000) due = o;
            } else {
                keep.put(o);
            }
        }
        c.getSharedPreferences(Widgets.PREF, Context.MODE_PRIVATE).edit().putString(KEY, keep.toString()).apply();
        if (due != null) {
            JSONObject s = Widgets.state(c);
            if (ok(due, s)) post(c, fill(due.optString("t"), s, due), fill(due.optString("b"), s, due), due.optString("hash", "agora"), due.optString("cmd", ""));
        }
        reschedule(c);
    }

    private static int[] nums(JSONObject s, JSONObject it) {
        boolean fresh = Widgets.fresh(s);
        JSONObject h = s == null ? null : s.optJSONObject("hoje");
        JSONObject w = s == null ? null : s.optJSONObject("sem");
        int min = fresh && h != null ? h.optInt("min") : 0;
        int meta = it.has("meta") ? it.optInt("meta") : (fresh && h != null ? h.optInt("meta") : 0);
        int rev = fresh && s != null ? s.optInt("rev") : it.optInt("rv", s == null ? 0 : s.optInt("rev"));
        int sem = w == null ? 0 : w.optInt("min");
        return new int[]{min, meta, rev, sem};
    }

    static boolean ok(JSONObject it, JSONObject s) {
        if (s != null && s.optJSONObject("timer") != null && Widgets.fresh(s)) return false;
        int[] n = nums(s, it);
        int min = n[0], meta = n[1], rev = n[2];
        for (String cond : it.optString("cond", "").split(",")) {
            String k = cond.trim();
            if (k.isEmpty()) continue;
            if (k.equals("nostudy") && min > 0) return false;
            if (k.equals("behind") && (meta <= 0 || min >= meta * 0.6)) return false;
            if (k.equals("metaok") && (meta <= 0 || min < meta)) return false;
            if (k.equals("rev") && rev <= 0) return false;
            if (k.startsWith("lt:")) {
                try {
                    if (min >= Integer.parseInt(k.substring(3))) return false;
                } catch (NumberFormatException ignored) {
                }
            }
        }
        return true;
    }

    static String fmt(int m) {
        if (m <= 0) return "0h";
        if (m < 60) return m + "min";
        int h = m / 60, r = m % 60;
        return r == 0 ? h + "h" : h + "h" + (r < 10 ? "0" : "") + r;
    }

    static String fill(String x, JSONObject s, JSONObject it) {
        int[] n = nums(s, it);
        int min = n[0], meta = n[1];
        int pct = meta > 0 ? Math.min(100, Math.round(min * 100f / meta)) : 0;
        return x.replace("{feito}", fmt(min))
                .replace("{meta}", fmt(meta))
                .replace("{falta}", fmt(Math.max(0, meta - min)))
                .replace("{pct}", pct + "%")
                .replace("{rev}", String.valueOf(n[2]))
                .replace("{semfeito}", fmt(n[3]));
    }

    static void post(Context c, String title, String body, String hash, String cmd) {
        channel(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        Notification n = new Notification.Builder(c, CH)
                .setSmallIcon(R.mipmap.ic_stat_cc)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new Notification.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setContentIntent(Widgets.open(c, hash == null || hash.isEmpty() ? "agora" : hash, cmd == null || cmd.isEmpty() ? null : cmd, 30))
                .setCategory(Notification.CATEGORY_REMINDER)
                .build();
        try {
            nm.notify(ID, n);
        } catch (SecurityException ignored) {
        }
    }
}
