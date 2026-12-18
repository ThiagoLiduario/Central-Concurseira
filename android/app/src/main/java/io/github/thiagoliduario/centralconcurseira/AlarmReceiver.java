package io.github.thiagoliduario.centralconcurseira;

import android.app.Notification;
import android.app.NotificationManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Dispara o aviso de fim do bloco ou da pausa. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (Lembretes.ACTION.equals(i.getAction())) {
            Lembretes.fire(c);
            return;
        }
        TimerNotif.channels(c);
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        if (nm == null) return;
        boolean pausa = "pausa".equals(i.getStringExtra("kind"));
        Notification n = new Notification.Builder(c, TimerNotif.CH_ALERT)
                .setSmallIcon(R.mipmap.ic_stat_cc)
                .setContentTitle(pausa ? "Pausa encerrada" : "Bloco concluído!")
                .setContentText(pausa ? "Hora do próximo bloco." : "Toque para registrar a sessão.")
                .setAutoCancel(true)
                .setContentIntent(TimerNotif.tap(c))
                .setCategory(Notification.CATEGORY_ALARM)
                .build();
        nm.cancel(TimerNotif.ID_TIMER);
        try {
            nm.notify(TimerNotif.ID_ALERT, n);
        } catch (SecurityException ignored) {
        }
        Widgets.updateAll(c);
    }
}
