package ro.meteoanm.capturi;

import android.Manifest;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.URLUtil;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

/**
 * Aplicația Meteo ANM: deschide lista de capturi zilnice și salvează pozele
 * în folderul Descărcări / Meteo ANM al telefonului.
 */
public class MainActivity extends Activity {

    private static final String ADRESA = "https://turtoiusebastian-lab.github.io/meteo-anm-capturi/";
    private static final String GAZDA = "turtoiusebastian-lab.github.io";
    private static final int COD_PERMISIUNE = 7;
    private static final long REINCARCA_DUPA_MS = 30 * 60 * 1000L;

    private WebView web;
    private ProgressBar incarcare;
    private LinearLayout faraInternet;
    private long ultimaIncarcare = 0;

    // descărcare amânată până primim permisiunea (doar Android 9 și mai vechi)
    private String urlAmanat, numeAmanat;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        FrameLayout radacina = new FrameLayout(this);
        radacina.setBackgroundColor(Color.parseColor("#eef3f8"));

        web = new WebView(this);
        radacina.addView(web, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        incarcare = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        incarcare.setIndeterminate(true);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(4));
        lp.gravity = Gravity.TOP;
        radacina.addView(incarcare, lp);

        faraInternet = construiesteEcranFaraInternet();
        radacina.addView(faraInternet, new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        faraInternet.setVisibility(View.GONE);

        setContentView(radacina);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setUserAgentString(s.getUserAgentString() + " MeteoANM-Android");
        CookieManager.getInstance().setAcceptCookie(true);

        web.addJavascriptInterface(new Punte(), "AplicatieAndroid");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                String cale = u.getPath() == null ? "" : u.getPath();
                if (GAZDA.equals(u.getHost()) && (cale.endsWith(".png") || cale.endsWith(".zip"))) {
                    descarca(u.toString(), URLUtil.guessFileName(u.toString(), null, null));
                    return true;
                }
                if (GAZDA.equals(u.getHost())) return false;
                // linkurile externe se deschid în browser
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                incarcare.setVisibility(View.VISIBLE);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                incarcare.setVisibility(View.GONE);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) {
                    incarcare.setVisibility(View.GONE);
                    faraInternet.setVisibility(View.VISIBLE);
                }
            }
        });
        web.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) ->
                descarca(url, URLUtil.guessFileName(url, contentDisposition, mimetype)));

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else incarca();
    }

    private void incarca() {
        faraInternet.setVisibility(View.GONE);
        ultimaIncarcare = SystemClock.elapsedRealtime();
        web.loadUrl(ADRESA);
    }

    @Override
    protected void onResume() {
        super.onResume();
        // dacă aplicația a stat mult în fundal, aducem lista nouă de capturi
        if (ultimaIncarcare > 0 && SystemClock.elapsedRealtime() - ultimaIncarcare > REINCARCA_DUPA_MS) {
            ultimaIncarcare = SystemClock.elapsedRealtime();
            web.reload();
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.inchideFereastra ? window.inchideFereastra() : false", rezultat -> {
            if ("true".equals(rezultat)) return;
            if (web.canGoBack()) web.goBack();
            else MainActivity.super.onBackPressed();
        });
    }

    /** Legătura cu pagina: butoanele "Descarcă" cheamă AplicatieAndroid.descarca(url, nume). */
    private class Punte {
        @JavascriptInterface
        public void descarca(String url, String nume) {
            runOnUiThread(() -> MainActivity.this.descarca(url, nume));
        }
    }

    private void descarca(String url, String nume) {
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            urlAmanat = url;
            numeAmanat = nume;
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, COD_PERMISIUNE);
            return;
        }
        try {
            String fisier = (nume == null || nume.isEmpty()) ? URLUtil.guessFileName(url, null, null) : nume;
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(url));
            r.setTitle(fisier);
            r.setDescription("Meteo ANM");
            r.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
            r.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, "Meteo ANM/" + fisier);
            DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
            dm.enqueue(r);
            Toast.makeText(this, "Se descarcă în Descărcări/Meteo ANM: " + fisier, Toast.LENGTH_LONG).show();
        } catch (Exception e) {
            Toast.makeText(this, "Descărcarea nu a pornit: " + e.getMessage(), Toast.LENGTH_LONG).show();
        }
    }

    @Override
    public void onRequestPermissionsResult(int cod, String[] permisiuni, int[] rezultate) {
        if (cod != COD_PERMISIUNE) return;
        if (rezultate.length > 0 && rezultate[0] == PackageManager.PERMISSION_GRANTED && urlAmanat != null) {
            descarca(urlAmanat, numeAmanat);
        } else {
            Toast.makeText(this, "Fără permisiune nu pot salva pozele în telefon.", Toast.LENGTH_LONG).show();
        }
        urlAmanat = null;
        numeAmanat = null;
    }

    private LinearLayout construiesteEcranFaraInternet() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER);
        l.setPadding(dp(32), dp(32), dp(32), dp(32));
        l.setBackgroundColor(Color.parseColor("#eef3f8"));
        l.setClickable(true);

        TextView t = new TextView(this);
        t.setText("Nu am putut încărca capturile.\nVerifică conexiunea la internet.");
        t.setTextSize(17);
        t.setTextColor(Color.parseColor("#1b2733"));
        t.setGravity(Gravity.CENTER);
        l.addView(t);

        Button b = new Button(this);
        b.setText("Încearcă din nou");
        LinearLayout.LayoutParams bp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        bp.topMargin = dp(20);
        l.addView(b, bp);
        b.setOnClickListener(v -> incarca());
        return l;
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
