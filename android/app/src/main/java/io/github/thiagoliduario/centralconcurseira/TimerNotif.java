package io.github.thiagoliduario.centralconcurseira;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;

import org.json.JSONObject;

/** Notificação fixa com o tempo do bloco e alarme no fim, funcionando com o app fechado. */
final class TimerNotif {
    static final String CH_TIMER = "timer";
    static final String CH_ALERT = "alerta";
    static final int ID_TIMER = 1;
    static final int ID_ALERT = 2;

    private TimerNotif() {}

    static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel t = new NotificationChannel(CH_TIMER, "Cronômetro", NotificationManager.IMPORTANCE_LOW);
        t.setShowBadge(false);
        t.setDescription("Tempo do bloco em andamento");
        nm.createNotificationChannel(t);
        NotificationChannel a = new NotificationChannel(CH_ALERT, "Fim do bloco", NotificationManager.IMPORTANCE_HIGH);
        a.setDescription("Aviso quando o bloco ou a pausa termina");
        a.enableVibration(true);
        a.setVibrationPattern(new long[]{0, 300, 150, 300, 150, 300});
        nm.createNotificationChannel(a);
    }

    static PendingIntent tap(Context c) {
        Intent i = new Intent(c, MainActivity.class);
        i.setAction(Intent.ACTION_VIEW);
        i.setData(Uri.parse("cc://open/agora/"));
        i.putExtra("hash", "agora");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        return PendingIntent.getActivity(c, 10, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent alarm(Context c, String kind) {
        Intent i = new Intent(c, AlarmReceiver.class);
        i.putExtra("kind", kind);
        return PendingIntent.getBroadcast(c, 11, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void apply(Context c, String json) {
        channels(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        AlarmManager am = c.getSystemService(AlarmManager.class);
        if (nm == null || am == null) return;
        JSONObject t = null;
        try {
            if (json != null && !json.isEmpty()) t = new JSONObject(json);
        } catch (Exception ignored) {
        }
        am.cancel(alarm(c, ""));
        if (t == null) {
            nm.cancel(ID_TIMER);
            return;
        }
        String mode = t.optString("mode", "foco");
        boolean pz = t.optBoolean("pz");
        boolean pausa = "pausa".equals(mode);
        boolean livre = "livre".equals(mode);
        long now = System.currentTimeMillis();
        long end = t.optLong("end");
        if (!pz && !livre && end <= now) {
            nm.cancel(ID_TIMER);
            return;
        }
        Notification.Builder b = new Notification.Builder(c, CH_TIMER)
                .setSmallIcon(R.mipmap.ic_stat_cc)
                .setContentTitle(pausa ? "Pausa" : t.optString("tit"))
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setContentIntent(tap(c))
                .setCategory(Notification.CATEGORY_PROGRESS);
        if (pz) {
            b.setShowWhen(false).setContentText("Pausado · restam " + t.optString("remTxt"));
        } else if (livre) {
            b.setUsesChronometer(true).setShowWhen(true).setWhen(t.optLong("start"))
                    .setContentText(t.optString("top").isEmpty() ? "Cronômetro livre" : t.optString("top"));
        } else {
            b.setUsesChronometer(true).setChronometerCountDown(true).setShowWhen(true).setWhen(end)
                    .setContentText(pausa ? "Levante, beba água e olhe para longe." : t.optString("top"));
            PendingIntent pi = alarm(c, mode);
            try {
                if (Build.VERSION.SDK_INT >= 31 && !am.canScheduleExactAlarms()) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, pi);
                } else {
                    am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, pi);
                }
            } catch (SecurityException e) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, end, pi);
            }
        }
        try {
            nm.notify(ID_TIMER, b.build());
        } catch (SecurityException ignored) {
        }
    }
}
