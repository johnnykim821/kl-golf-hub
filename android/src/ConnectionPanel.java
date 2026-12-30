package io.github.johnnykim821.klfairway;

import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ImageView;
import android.widget.ScrollView;
import android.widget.TextView;

final class ConnectionPanel extends ScrollView {

    private static final int COLOR_BACKGROUND = 0xFFF6F4EC;
    private static final int COLOR_DEEP_GREEN = 0xFF0E3B2B;
    private static final int COLOR_DEEP_GREEN_PRESSED = 0xFF09291E;
    private static final int COLOR_BODY_TEXT = 0xFF3E5249;
    private static final int COLOR_GOLD = 0xFFC5A253;
    private static final int COLOR_GOLD_BORDER = 0x80C5A253;
    private static final int COLOR_BUTTON_RIPPLE = 0x33F6F4EC;

    private static final String TITLE_TEXT = "暂时无法连接";
    private static final String BODY_TEXT = "请检查网络连接，然后重试。";
    private static final String RETRY_TEXT = "重新加载";

    ConnectionPanel(Context context, final Runnable retry) {
        super(context);

        setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        setBackgroundColor(COLOR_BACKGROUND);
        setFillViewport(true);
        setClipToPadding(false);
        setVerticalScrollBarEnabled(true);
        setScrollbarFadingEnabled(true);
        setOverScrollMode(OVER_SCROLL_IF_CONTENT_SCROLLS);

        LinearLayout viewportContainer = new LinearLayout(context);
        viewportContainer.setOrientation(LinearLayout.VERTICAL);
        viewportContainer.setGravity(Gravity.CENTER);
        int horizontalPad = dp(context, 24f);
        int verticalPad = dp(context, 32f);
        viewportContainer.setPadding(horizontalPad, verticalPad, horizontalPad, verticalPad);
        addView(viewportContainer, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        MaxWidthLinearLayout contentColumn = new MaxWidthLinearLayout(context, dp(context, 360f));
        contentColumn.setOrientation(LinearLayout.VERTICAL);
        contentColumn.setGravity(Gravity.CENTER_HORIZONTAL);
        viewportContainer.addView(contentColumn, new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        ));

        ImageView emblemView = new ImageView(context);
        emblemView.setImageResource(R.drawable.flag);
        GradientDrawable badge = new GradientDrawable();
        badge.setShape(GradientDrawable.OVAL);
        badge.setColor(COLOR_DEEP_GREEN);
        emblemView.setBackground(badge);
        emblemView.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        int emblemSize = dp(context, 88f);
        contentColumn.addView(emblemView, new LinearLayout.LayoutParams(emblemSize, emblemSize));

        TextView titleView = new TextView(context);
        titleView.setText(TITLE_TEXT);
        titleView.setTextColor(COLOR_DEEP_GREEN);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f);
        titleView.setTypeface(Typeface.DEFAULT_BOLD);
        titleView.setGravity(Gravity.CENTER_HORIZONTAL);
        titleView.setLineSpacing(0f, 1.25f);
        titleView.setLetterSpacing(0.02f);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        titleParams.topMargin = dp(context, 24f);
        contentColumn.addView(titleView, titleParams);

        View goldAccent = new View(context);
        goldAccent.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        GradientDrawable accentDrawable = new GradientDrawable();
        accentDrawable.setShape(GradientDrawable.RECTANGLE);
        accentDrawable.setCornerRadius(dp(context, 2f));
        accentDrawable.setColor(COLOR_GOLD);
        goldAccent.setBackground(accentDrawable);
        LinearLayout.LayoutParams accentParams = new LinearLayout.LayoutParams(
                dp(context, 32f),
                Math.max(2, dp(context, 2.5f))
        );
        accentParams.topMargin = dp(context, 14f);
        contentColumn.addView(goldAccent, accentParams);

        TextView bodyView = new TextView(context);
        bodyView.setText(BODY_TEXT);
        bodyView.setTextColor(COLOR_BODY_TEXT);
        bodyView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f);
        bodyView.setGravity(Gravity.CENTER_HORIZONTAL);
        bodyView.setLineSpacing(0f, 1.45f);
        LinearLayout.LayoutParams bodyParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        bodyParams.topMargin = dp(context, 16f);
        contentColumn.addView(bodyView, bodyParams);

        Button retryButton = new Button(context);
        retryButton.setText(RETRY_TEXT);
        retryButton.setTextColor(COLOR_BACKGROUND);
        retryButton.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16f);
        retryButton.setTypeface(Typeface.DEFAULT_BOLD);
        retryButton.setAllCaps(false);
        retryButton.setLetterSpacing(0.04f);
        retryButton.setGravity(Gravity.CENTER);
        retryButton.setMinHeight(dp(context, 52f));
        retryButton.setMinimumHeight(dp(context, 52f));
        retryButton.setMinWidth(0);
        retryButton.setMinimumWidth(0);
        int buttonPadH = dp(context, 20f);
        int buttonPadV = dp(context, 14f);
        retryButton.setPadding(buttonPadH, buttonPadV, buttonPadH, buttonPadV);
        retryButton.setBackground(createRetryButtonBackground(context));
        retryButton.setStateListAnimator(null);
        retryButton.setElevation(0f);
        retryButton.setOnClickListener(v -> retry.run());
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        buttonParams.topMargin = dp(context, 30f);
        contentColumn.addView(retryButton, buttonParams);
    }

    private static Drawable createRetryButtonBackground(Context context) {
        float cornerRadius = dp(context, 14f);
        ColorStateList fillColors = new ColorStateList(
                new int[][]{
                        new int[]{android.R.attr.state_pressed},
                        new int[]{}
                },
                new int[]{
                        COLOR_DEEP_GREEN_PRESSED,
                        COLOR_DEEP_GREEN
                }
        );

        GradientDrawable content = new GradientDrawable();
        content.setShape(GradientDrawable.RECTANGLE);
        content.setCornerRadius(cornerRadius);
        content.setColor(fillColors);
        content.setStroke(Math.max(1, dp(context, 1f)), COLOR_GOLD_BORDER);

        GradientDrawable mask = new GradientDrawable();
        mask.setShape(GradientDrawable.RECTANGLE);
        mask.setCornerRadius(cornerRadius);
        mask.setColor(Color.WHITE);

        return new RippleDrawable(ColorStateList.valueOf(COLOR_BUTTON_RIPPLE), content, mask);
    }

    private static int dp(Context context, float value) {
        return Math.round(TypedValue.applyDimension(
                TypedValue.COMPLEX_UNIT_DIP,
                value,
                context.getResources().getDisplayMetrics()
        ));
    }

    private static final class MaxWidthLinearLayout extends LinearLayout {

        private final int maxWidthPx;

        MaxWidthLinearLayout(Context context, int maxWidthPx) {
            super(context);
            this.maxWidthPx = maxWidthPx;
        }

        @Override
        protected void onMeasure(int widthMeasureSpec, int heightMeasureSpec) {
            int mode = MeasureSpec.getMode(widthMeasureSpec);
            int size = MeasureSpec.getSize(widthMeasureSpec);
            if (maxWidthPx > 0 && (mode == MeasureSpec.UNSPECIFIED || size > maxWidthPx)) {
                int constrainedMode = mode == MeasureSpec.UNSPECIFIED ? MeasureSpec.AT_MOST : mode;
                widthMeasureSpec = MeasureSpec.makeMeasureSpec(maxWidthPx, constrainedMode);
            }
            super.onMeasure(widthMeasureSpec, heightMeasureSpec);
        }
    }
}
