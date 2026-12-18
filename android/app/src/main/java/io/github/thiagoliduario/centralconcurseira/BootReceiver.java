package io.github.thiagoliduario.centralconcurseira;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Depois de reiniciar o aparelho ou atualizar o app, reagenda os lembretes. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Lembretes.reschedule(c);
        Widgets.updateAll(c);
    }
}
