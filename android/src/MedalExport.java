package io.github.johnnykim821.klfairway;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import android.webkit.WebView;
import android.widget.Toast;
import java.io.IOException;
import java.io.OutputStream;
import org.json.JSONException;
import org.json.JSONTokener;

/** WebView has no browser download manager for the career hall's in-memory PNG. */
final class MedalExport {
    static final int REQUEST = 41;
    static final String ACTION = "klfairway:save-medal";
    private final Activity activity;
    private byte[] pending;

    MedalExport(Activity activity) { this.activity = activity; }

    static void install(WebView web) {
        web.evaluateJavascript("(()=>{if(window.klSaveInstalled)return;" +
            "window.klSaveInstalled=true;document.addEventListener('click',e=>{" +
            "if(e.isTrusted && e.target.closest('dialog[open] a[download][href^=\"blob:\"]')){" +
            "e.preventDefault();location.href='" + ACTION + "'}},true)})()", null);
    }

    // Read only the visible card. Never expose a native bridge or accept a path from the page.
    void choose(WebView web) {
        if (pending != null) return;
        web.evaluateJavascript("(()=>{const a=document.querySelector('dialog[open] a[download]');" +
            "if(!a)return;const i=a.closest('dialog').querySelector('img');" +
            "if(!i||!i.complete||i.src!==a.href||!i.src.startsWith('blob:'))return;" +
            "const c=document.createElement('canvas');c.width=1080;c.height=1440;" +
            "c.getContext('2d').drawImage(i,0,0,c.width,c.height);" +
            "return c.toDataURL('image/png').split(',')[1]})()", result -> {
            if (activity.isDestroyed()) return;
            try {
                if (result == null || result.length() > 8000000) throw new IllegalArgumentException();
                Object value = new JSONTokener(result).nextValue();
                if (!(value instanceof String)) throw new IllegalArgumentException();
                pending = Base64.decode((String) value, Base64.DEFAULT);
                Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                        .addCategory(Intent.CATEGORY_OPENABLE).setType("image/png")
                        .putExtra(Intent.EXTRA_TITLE, "KL-Fairway.png");
                activity.startActivityForResult(intent, REQUEST);
            } catch (JSONException | IllegalArgumentException | ActivityNotFoundException ex) {
                pending = null;
                message("暂时无法保存，请截屏留存");
            }
        });
    }

    void finish(Uri target) {
        byte[] image = pending;
        pending = null;
        if (target == null) return;
        if (image == null || !"content".equals(target.getScheme())) {
            message("请重新选择保存位置");
            return;
        }
        new Thread(() -> {
            try (OutputStream out = activity.getContentResolver().openOutputStream(target, "wt")) {
                if (out == null) throw new IOException();
                out.write(image);
            } catch (IOException | RuntimeException ex) {
                message("保存失败，请重试");
                return;
            }
            message("纪念卡已保存");
        }).start();
    }

    private void message(String text) {
        activity.runOnUiThread(() -> Toast.makeText(activity, text, Toast.LENGTH_SHORT).show());
    }
}
