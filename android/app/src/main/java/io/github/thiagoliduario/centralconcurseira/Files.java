package io.github.thiagoliduario.centralconcurseira;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.widget.Toast;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Locale;

/** Salva arquivos em Downloads e abre PDFs guardados no app. */
final class Files {
    private Files() {}

    static String saveToDownloads(Context c, String name, byte[] data, String mime) throws IOException {
        if (mime == null || mime.isEmpty()) mime = "application/octet-stream";
        String safe = name == null || name.isEmpty() ? "arquivo" : name.replaceAll("[\\\\/:*?\"<>|]", "_");
        if (Build.VERSION.SDK_INT >= 29) {
            ContentValues v = new ContentValues();
            v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
            v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
            v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri u = c.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
            if (u == null) throw new IOException("sem acesso à pasta Downloads");
            try (OutputStream o = c.getContentResolver().openOutputStream(u)) {
                if (o == null) throw new IOException("sem acesso à pasta Downloads");
                o.write(data);
            }
            return "Salvo em Downloads: " + safe;
        }
        File dir = c.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) dir = c.getFilesDir();
        if (!dir.exists()) dir.mkdirs();
        File f = new File(dir, safe);
        try (FileOutputStream o = new FileOutputStream(f)) {
            o.write(data);
        }
        return "Salvo em " + f.getAbsolutePath();
    }

    static void openShared(Activity a, String name, byte[] data, String mime) throws IOException {
        File dir = new File(a.getCacheDir(), "share");
        if (!dir.exists()) dir.mkdirs();
        String safe = (name == null || name.isEmpty() ? "arquivo" : name).replaceAll("[^A-Za-z0-9._ -]", "_");
        if (!safe.toLowerCase(Locale.ROOT).endsWith(".pdf")) safe += ".pdf";
        File f = new File(dir, safe);
        try (FileOutputStream o = new FileOutputStream(f)) {
            o.write(data);
        }
        final Uri u = Uri.parse("content://" + a.getPackageName() + ".files/" + Uri.encode(safe));
        final Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(u, mime);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        a.runOnUiThread(() -> {
            try {
                a.startActivity(i);
            } catch (ActivityNotFoundException e) {
                Toast.makeText(a, "Instale um leitor de PDF para abrir este arquivo.", Toast.LENGTH_LONG).show();
            }
        });
    }
}
