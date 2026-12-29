package ro.meteoanm.capturi;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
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

import org.json.JSONObject;

/**
 * Aplicația Meteo ANM: deschide lista de capturi zilnice. Pozele descărcate apar
 * în Galerie (Imagini/Meteo ANM), iar PDF-urile și ZIP-urile în Descărcări/Meteo ANM.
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
    private String testApasa;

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
                if (GAZDA.equals(u.getHost()) && (cale.endsWith(".png") || cale.endsWith(".pdf") || cale.endsWith(".zip"))) {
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
                android.util.Log.i(Salvare.TAG, "Pagina încărcată: " + url);
                if (testApasa != null) {
                    String[] selectoare = testApasa.split(" >> ");
                    testApasa = null;
                    apasaCandApare(selectoare, 0, 30);
                }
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

        // Doar pentru testele automate (versiunea de test): apasă un buton din pagină.
        boolean versiuneTest = (getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0;
        if (versiuneTest) {
            WebView.setWebContentsDebuggingEnabled(true);
            testApasa = getIntent().getStringExtra("test_apasa");
        }

        if (savedInstanceState != null) web.restoreState(savedInstanceState);
        else incarca();
    }

    /** Doar pentru teste: apasă butoanele pe rând; pe fiecare îl așteaptă cel mult "ramase" secunde. */
    private void apasaCandApare(String[] selectoare, int i, int ramase) {
        if (i >= selectoare.length) return;
        String js = "(function(){var e=document.querySelector(" + JSONObject.quote(selectoare[i]) + ");"
                + "if(!e)return 'lipsa';e.click();return 'apasat';})()";
        web.postDelayed(() -> web.evaluateJavascript(js, rezultat -> {
            android.util.Log.i(Salvare.TAG, "Test apăsare " + selectoare[i] + ": " + rezultat);
            if (rezultat == null || !rezultat.contains("lipsa")) apasaCandApare(selectoare, i + 1, 30);
            else if (ramase > 1) apasaCandApare(selectoare, i, ramase - 1);
        }), 1000);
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

        /** Pagina verifică prin existența acestei metode că aplicația știe să salveze și PDF-uri. */
        @JavascriptInterface
        public int versiune() {
            return 2;
        }
    }

    private void descarca(String url, String nume) {
        Uri u = Uri.parse(url);
        if (!"https".equals(u.getScheme()) || !GAZDA.equals(u.getHost())) {
            anunta("Pot descărca doar pozele Meteo ANM.", true);
            return;
        }
        if (Build.VERSION.SDK_INT <= Build.VERSION_CODES.P
                && checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
            urlAmanat = url;
            numeAmanat = nume;
            requestPermissions(new String[]{Manifest.permission.WRITE_EXTERNAL_STORAGE}, COD_PERMISIUNE);
            return;
        }
        String brut = (nume == null || nume.trim().isEmpty()) ? URLUtil.guessFileName(url, null, null) : nume.trim();
        final String fisier = brut.replaceAll("[\\\\/:*?\"<>|]", "_");
        // Descărcăm în fundal, ca aplicația să nu se blocheze.
        new Thread(() -> {
            try {
                String unde = Salvare.salveaza(getApplicationContext(), url, fisier);
                anunta("Salvat în " + unde + ": " + fisier, false);
            } catch (Exception e) {
                android.util.Log.e(Salvare.TAG, "Descărcare eșuată: " + url, e);
                anunta("Descărcarea nu a reușit. Verifică internetul și încearcă din nou.", true);
            }
        }).start();
    }

    /** Arată mesajul în pagină (aratMesaj) și ca Toast. */
    private void anunta(String text, boolean eroare) {
        runOnUiThread(() -> {
            Toast.makeText(this, text, Toast.LENGTH_LONG).show();
            String js = "window.aratMesaj && window.aratMesaj(" + JSONObject.quote(text) + ", " + eroare + ")";
            web.evaluateJavascript(js, null);
        });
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
