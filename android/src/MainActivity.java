package io.github.johnnykim821.klfairway;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.ProgressBar;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

public final class MainActivity extends Activity {
    private static final String HOME = "https://johnnykim821.github.io/kl-golf-hub/";
    private static final String DISMISS =
        "(()=>{const dialog=[...document.querySelectorAll('dialog[open]')].pop();" +
        "if(dialog){dialog.dispatchEvent(new Event('cancel',{cancelable:true}));return true}" +
        "const close=document.querySelector('button[aria-label=关闭弹窗]');" +
        "if(close){close.click();return true}" +
        "if(document.querySelector('[role=dialog]')){" +
        "window.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape'}));return true}" +
        "return false})()";

    private final MedalExport medal = new MedalExport(this);
    private WebView web;
    private ConnectionPanel error;
    private ProgressBar progress;
    private String destination = HOME;
    private boolean failed;
    private boolean checking;
    private final Runnable timeout = this::fail;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(getColor(R.color.green));
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() |
                        WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        web.setBackgroundColor(0xfff6f4ec);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportZoom(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new Navigation());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public void onProgressChanged(WebView view, int value) {
                progress.setProgress(value);
            }
        });
        root.addView(web);
        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        root.addView(progress, -1, Math.round(3 * getResources().getDisplayMetrics().density));
        error = new ConnectionPanel(this, this::load);
        root.addView(error);
        setContentView(root);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
        if (state != null && internal(state.getString("url"))) destination = state.getString("url");
        load();
    }

    // Keep query-based site updates and fragment routing, never another GitHub Pages project.
    private static boolean internal(String url) {
        if (url == null) return false;
        Uri uri = Uri.parse(url);
        return "https".equals(uri.getScheme())
                && "johnnykim821.github.io".equals(uri.getEncodedAuthority())
                && "/kl-golf-hub/".equals(uri.getEncodedPath());
    }

    private void load() {
        failed = false;
        error.setVisibility(View.GONE);
        web.setVisibility(View.VISIBLE);
        progress.setVisibility(View.VISIBLE);
        web.loadUrl(destination);
    }

    private void fail() {
        failed = true;
        web.removeCallbacks(timeout);
        web.setVisibility(View.INVISIBLE);
        progress.setVisibility(View.GONE);
        error.setVisibility(View.VISIBLE);
    }

    private final class Navigation extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) return false;
            Uri uri = request.getUrl();
            if (internal(uri.toString())) return false;
            if (request.hasGesture() && internal(view.getUrl()) && MedalExport.ACTION.equals(uri.toString())) {
                medal.choose(view);
                return true;
            }
            if (request.hasGesture() && "https".equals(uri.getScheme()) && uri.getHost() != null) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                } catch (ActivityNotFoundException e) {
                    Toast.makeText(MainActivity.this, "请安装浏览器后再打开链接", Toast.LENGTH_SHORT).show();
                }
            }
            return true;
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap favicon) {
            if (!internal(url)) {
                view.stopLoading();
                fail();
                return;
            }
            destination = url;
            checking = false;
            web.removeCallbacks(timeout);
            web.postDelayed(timeout, 30000);
            progress.setVisibility(View.VISIBLE);
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError e) {
            if (request.isForMainFrame()) fail();
        }

        @Override public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse response) {
            if (request.isForMainFrame()) fail();
        }

        @Override public void onPageCommitVisible(WebView view, String url) {
            // Slow third-party photos must not turn a usable screen into a timeout.
            startChecking(url);
        }

        @Override public void onPageFinished(WebView view, String url) {
            startChecking(url);
        }

        private void startChecking(String url) {
            if (checking || failed || !internal(url)) return;
            checking = true;
            checkReady();
        }
    }

    // A cached HTML document without the React bundle must not leave a blank screen.
    private void checkReady() {
        if (!checking || failed || isDestroyed()) return;
        web.evaluateJavascript("!!document.querySelector('#root > *')", ready -> {
            if (!checking || failed || isDestroyed()) return;
            if ("true".equals(ready)) {
                web.removeCallbacks(timeout);
                MedalExport.install(web);
                progress.setVisibility(View.GONE);
            } else {
                web.postDelayed(this::checkReady, 400);
            }
        });
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == MedalExport.REQUEST) {
            medal.finish(result == RESULT_OK && data != null ? data.getData() : null);
        }
    }

    @Override public void onBackPressed() { back(); }

    private void back() {
        if (failed) {
            finish();
            return;
        }
        web.evaluateJavascript(DISMISS, dismissed -> {
            if ("true".equals(dismissed) || isDestroyed()) return;
            if (web.canGoBack()) web.goBack();
            else moveTaskToBack(true);
        });
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("url", web.getUrl());
    }

    @Override protected void onPause() {
        web.onPause();
        super.onPause();
    }

    @Override protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override protected void onDestroy() {
        web.removeCallbacks(timeout);
        ((FrameLayout) web.getParent()).removeView(web);
        web.destroy();
        super.onDestroy();
    }
}
