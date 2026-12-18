package io.github.thiagoliduario.centralconcurseira;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;

public class RevisoesWidget extends AppWidgetProvider {
    @Override
    public void onUpdate(Context c, AppWidgetManager m, int[] ids) {
        Widgets.render(c, m, ids, RevisoesWidget.class);
    }
}
