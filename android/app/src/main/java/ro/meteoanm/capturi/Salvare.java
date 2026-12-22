package ro.meteoanm.capturi;

import android.annotation.TargetApi;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Locale;

/**
 * Salvează un fișier descărcat în locul potrivit din telefon:
 *  - pozele (.png) în Imagini/Meteo ANM, ca să apară în Galerie;
 *  - celelalte (.pdf, .zip) în Descărcări/Meteo ANM.
 */
final class Salvare {

    static final String FOLDER = "Meteo ANM";
    static final String TAG = "MeteoANM";

    private Salvare() { }

    /** Descarcă url și îl salvează ca "nume", cu până la 3 încercări (semnal slab). Întoarce locul. */
    static String salveaza(Context ctx, String url, String nume) throws IOException {
        IOException ultima = null;
        for (int incercare = 1; incercare <= 3; incercare++) {
            try {
                String unde = oIncercare(ctx, url, nume);
                Log.i(TAG, "Salvat " + nume + " în " + unde);
                return unde;
            } catch (IOException e) {
                ultima = e;
                Log.w(TAG, "Încercarea " + incercare + " pentru " + nume + " a eșuat: " + e);
                try { Thread.sleep(2000L * incercare); } catch (InterruptedException ie) { break; }
            }
        }
        throw ultima;
    }

    private static String oIncercare(Context ctx, String url, String nume) throws IOException {
        String mic = nume.toLowerCase(Locale.ROOT);
        boolean poza = mic.endsWith(".png");
        // Tipul trebuie să se potrivească cu numele, altfel Android adaugă altă extensie.
        String mime = poza ? "image/png" : mic.endsWith(".pdf") ? "application/pdf" : "application/zip";

        HttpURLConnection con = (HttpURLConnection) new URL(url).openConnection();
        con.setConnectTimeout(20000);
        con.setReadTimeout(60000);
        con.setInstanceFollowRedirects(true);
        try {
            int cod = con.getResponseCode();
            if (cod != 200) throw new IOException("HTTP " + cod);
            try (InputStream in = con.getInputStream()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) salveazaMediaStore(ctx, in, nume, mime, poza);
                else salveazaFisier(ctx, in, nume, mime, poza);
            }
        } finally {
            con.disconnect();
        }
        return poza ? "Galerie (Imagini/" + FOLDER + ")" : "Descărcări/" + FOLDER;
    }

    /** Android 10 și mai nou: prin MediaStore, fără nicio permisiune. */
    @TargetApi(Build.VERSION_CODES.Q)
    private static void salveazaMediaStore(Context ctx, InputStream in, String nume, String mime, boolean poza) throws IOException {
        ContentResolver cr = ctx.getContentResolver();
        Uri colectie = poza
                ? MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                : MediaStore.Downloads.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
        ContentValues v = new ContentValues();
        v.put(MediaStore.MediaColumns.DISPLAY_NAME, nume);
        v.put(MediaStore.MediaColumns.MIME_TYPE, mime);
        v.put(MediaStore.MediaColumns.RELATIVE_PATH,
                (poza ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS) + "/" + FOLDER);
        v.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri uri = cr.insert(colectie, v);
        if (uri == null) throw new IOException("Nu am putut crea fișierul");
        try (OutputStream out = cr.openOutputStream(uri)) {
            if (out == null) throw new IOException("Nu am putut scrie fișierul");
            copiaza(in, out);
        } catch (IOException e) {
            cr.delete(uri, null, null);
            throw e;
        }
        v.clear();
        v.put(MediaStore.MediaColumns.IS_PENDING, 0);
        cr.update(uri, v, null, null);
    }

    /** Android 9 și mai vechi: fișier obișnuit + anunțăm Galeria. */
    @SuppressWarnings("deprecation")
    private static void salveazaFisier(Context ctx, InputStream in, String nume, String mime, boolean poza) throws IOException {
        File baza = Environment.getExternalStoragePublicDirectory(
                poza ? Environment.DIRECTORY_PICTURES : Environment.DIRECTORY_DOWNLOADS);
        File folder = new File(baza, FOLDER);
        if (!folder.exists() && !folder.mkdirs()) throw new IOException("Nu am putut crea folderul");
        File f = new File(folder, nume);
        String baz = nume, ext = "";
        int punct = nume.lastIndexOf('.');
        if (punct > 0) { baz = nume.substring(0, punct); ext = nume.substring(punct); }
        for (int i = 2; f.exists(); i++) f = new File(folder, baz + " (" + i + ")" + ext);
        try (OutputStream out = new FileOutputStream(f)) {
            copiaza(in, out);
        }
        MediaScannerConnection.scanFile(ctx, new String[]{f.getAbsolutePath()}, new String[]{mime}, null);
    }

    private static void copiaza(InputStream in, OutputStream out) throws IOException {
        byte[] buf = new byte[64 * 1024];
        int n;
        while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
    }
}
