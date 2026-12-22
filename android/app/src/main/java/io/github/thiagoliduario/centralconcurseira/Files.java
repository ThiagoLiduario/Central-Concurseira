package io.github.thiagoliduario.centralconcurseira;

import android.app.Activity;
import android.content.ClipData;
import android.content.ActivityNotFoundException;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.ArrayList;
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

    static String saveToGallery(Context c, String name, byte[] data) throws IOException {
        String safe = safeName(name);
        if (Build.VERSION.SDK_INT < 29) return saveToDownloads(c, safe, data, "image/png");
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, safe);
        v.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
        v.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/Central Concurseira");
        Uri u = c.getContentResolver().insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v);
        if (u == null) throw new IOException("sem acesso à galeria");
        try (OutputStream o = c.getContentResolver().openOutputStream(u)) {
            if (o == null) throw new IOException("sem acesso à galeria");
            o.write(data);
        }
        return "Salva na galeria";
    }

    static void shareImages(Activity a, JSONArray list) throws IOException, JSONException {
        File dir = new File(a.getCacheDir(), "share");
        if (!dir.exists()) dir.mkdirs();
        ArrayList<Uri> us = new ArrayList<>();
        for (int k = 0; k < list.length(); k++) {
            JSONObject x = list.getJSONObject(k);
            String safe = safeName(x.optString("n"));
            try (FileOutputStream o = new FileOutputStream(new File(dir, safe))) {
                o.write(Base64.decode(x.getString("b"), Base64.DEFAULT));
            }
            us.add(Uri.parse("content://" + a.getPackageName() + ".files/" + Uri.encode(safe)));
        }
        if (us.isEmpty()) return;
        final Intent i;
        if (us.size() == 1) {
            i = new Intent(Intent.ACTION_SEND);
            i.putExtra(Intent.EXTRA_STREAM, us.get(0));
        } else {
            i = new Intent(Intent.ACTION_SEND_MULTIPLE);
            i.putParcelableArrayListExtra(Intent.EXTRA_STREAM, us);
        }
        i.setType("image/png");
        ClipData clip = ClipData.newRawUri("", us.get(0));
        for (int k = 1; k < us.size(); k++) clip.addItem(new ClipData.Item(us.get(k)));
        i.setClipData(clip);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        a.runOnUiThread(() -> a.startActivity(Intent.createChooser(i, "Compartilhar")));
    }

    private static String safeName(String name) {
        String s = (name == null || name.isEmpty() ? "imagem" : name).replaceAll("[^A-Za-z0-9._ -]", "_");
        return s.toLowerCase(Locale.ROOT).endsWith(".png") ? s : s + ".png";
    }
}
