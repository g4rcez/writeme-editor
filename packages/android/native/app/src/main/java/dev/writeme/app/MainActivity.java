package dev.writeme.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.WebView;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

public class MainActivity extends BridgeActivity {
    private boolean pageStarted;
    private Intent earlyShare;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // An activity rebuilt by the system, or reopened from Recents, gets its old intent: that share was already offered.
        boolean replayed = savedInstanceState != null
            || (getIntent().getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        // Capacitor reads the launch URL from this intent while it starts.
        setIntent(replayed ? new Intent(getIntent()).setAction(Intent.ACTION_MAIN).setData(null) : asShareLink(getIntent()));
        super.onCreate(savedInstanceState);
        if (bridge == null) return;
        // Capacitor drops the events it holds when the page starts, so a share that came before then is sent again.
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public void onPageStarted(WebView webView) {
                pageStarted = true;
                if (earlyShare != null) bridge.onNewIntent(earlyShare);
                earlyShare = null;
            }
        });
    }

    @Override
    protected void onNewIntent(Intent intent) {
        Intent link = asShareLink(intent);
        if (!pageStarted && Intent.ACTION_VIEW.equals(link.getAction())) earlyShare = link;
        super.onNewIntent(link);
    }

    /** Shared text becomes a writeme://share link, which Capacitor hands to the web app like any opened link. */
    private static Intent asShareLink(Intent intent) {
        CharSequence text = intent.getCharSequenceExtra(Intent.EXTRA_TEXT);
        if (!Intent.ACTION_SEND.equals(intent.getAction()) || text == null) return intent;
        String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
        Uri link = new Uri.Builder()
            .scheme("writeme")
            .authority("share")
            .appendQueryParameter("text", text.toString())
            .appendQueryParameter("subject", subject == null ? "" : subject)
            .build();
        return new Intent(intent).setAction(Intent.ACTION_VIEW).setData(link);
    }
}
