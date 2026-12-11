package com.backupstrats.telemetry;

import android.app.Activity;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Insets;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.graphics.drawable.StateListDrawable;
import android.os.Build;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.ToggleButton;

/** Shared native presentation for the recorder and atlas. Data stays in the existing services. */
final class AppUi {
    static final int BACKGROUND = 0xff000000, SURFACE = 0xff101714;
    static final int CONTROL = 0xff23393c, BORDER = 0xff5a7476;
    static final int TEXT = 0xffe3eeea, MUTED = 0xffa8bbb5, ACCENT = 0xffb8f0df;
    static final int DANGER = 0xffffaaa3;

    private AppUi() {}

    static int dp(Context context, float value) {
        return (int) (context.getResources().getDisplayMetrics().density * value + .5f);
    }

    @SuppressWarnings("deprecation")
    static LinearLayout screen(Activity activity) {
        activity.getWindow().setStatusBarColor(BACKGROUND);
        activity.getWindow().setNavigationBarColor(BACKGROUND);
        activity.getWindow().setStatusBarContrastEnforced(false);
        activity.getWindow().setNavigationBarContrastEnforced(false);
        activity.getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        if (Build.VERSION.SDK_INT >= 30) {
            activity.getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller = activity.getWindow().getInsetsController();
            if (controller != null) controller.setSystemBarsAppearance(0,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        } else {
            activity.getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }

        FrameLayout viewport = new FrameLayout(activity);
        viewport.setBackgroundColor(BACKGROUND);
        ScrollView scroll = new ScrollView(activity);
        scroll.setBackgroundColor(BACKGROUND);
        scroll.setFillViewport(true);
        scroll.setClipToPadding(false);
        FrameLayout frame = new FrameLayout(activity);
        LinearLayout content = new LinearLayout(activity) {
            @Override protected void onMeasure(int width, int height) {
                int available = MeasureSpec.getSize(width);
                super.onMeasure(MeasureSpec.makeMeasureSpec(Math.min(available, dp(activity, 720)),
                    MeasureSpec.getMode(width)), height);
            }
        };
        content.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(activity, 18);
        content.setPadding(pad, pad, pad, dp(activity, 28));
        frame.addView(content, new FrameLayout.LayoutParams(-1, -2, Gravity.TOP | Gravity.CENTER_HORIZONTAL));
        scroll.addView(frame, new ScrollView.LayoutParams(-1, -1));
        viewport.addView(scroll, new FrameLayout.LayoutParams(-1, -1));
        // Resize the scroll viewport, rather than padding its contents, so focus and IME Next
        // keep fields above the keyboard even on Android's enforced edge-to-edge windows.
        viewport.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets keyboard = insets.getInsets(WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, Math.max(safe.bottom, keyboard.bottom));
                return WindowInsets.CONSUMED;
            }
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        activity.setContentView(viewport);
        viewport.requestApplyInsets();
        return content;
    }

    static void heading(LinearLayout parent, String kicker, String title, String subtitle) {
        TextView brand = text(parent, kicker, 12, ACCENT);
        brand.setTypeface(Typeface.MONOSPACE);
        brand.setLetterSpacing(.12f);
        TextView name = text(parent, title, 28, TEXT);
        name.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        name.setAccessibilityHeading(true);
        if (!subtitle.isEmpty()) text(parent, subtitle, 14, MUTED);
    }

    static LinearLayout section(LinearLayout parent, String title) {
        Context context = parent.getContext();
        LinearLayout section = new LinearLayout(context);
        section.setOrientation(LinearLayout.VERTICAL);
        int pad = dp(context, 14);
        section.setPadding(pad, pad, pad, pad);
        section.setBackground(surface(context, SURFACE, 0xff2d4140));
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(context, 16);
        parent.addView(section, params);
        if (!title.isEmpty()) {
            TextView label = text(section, title, 12, ACCENT);
            label.setTypeface(Typeface.MONOSPACE);
            label.setLetterSpacing(.08f);
            label.setAccessibilityHeading(true);
        }
        return section;
    }

    static TextView text(LinearLayout parent, String value, int size, int color) {
        TextView text = new TextView(parent.getContext());
        text.setText(value);
        text.setTextColor(color);
        text.setTextSize(size);
        text.setLineSpacing(dp(parent.getContext(), 3), 1);
        text.setPadding(0, dp(parent.getContext(), 4), 0, dp(parent.getContext(), 8));
        parent.addView(text, new LinearLayout.LayoutParams(-1, -2));
        return text;
    }

    static Button button(LinearLayout parent, String text, View.OnClickListener action) {
        Button button = new Button(parent.getContext());
        button.setText(text);
        button.setOnClickListener(action);
        styleButton(button, false);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(parent.getContext(), 8);
        parent.addView(button, params);
        return button;
    }

    static void styleButton(Button button, boolean primary) {
        Context context = button.getContext();
        button.setAllCaps(false);
        button.setTextSize(15);
        button.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        button.setMinHeight(dp(context, 52));
        button.setMinimumHeight(dp(context, 52));
        button.setPadding(dp(context, 14), dp(context, 12), dp(context, 14), dp(context, 12));
        button.setTextColor(new ColorStateList(new int[][] { {-android.R.attr.state_enabled}, {} },
            new int[] { MUTED, primary ? BACKGROUND : TEXT }));
        StateListDrawable states = new StateListDrawable();
        states.addState(new int[] {-android.R.attr.state_enabled}, surface(context, SURFACE, BORDER));
        states.addState(new int[] {android.R.attr.state_focused}, surface(context, primary ? ACCENT : CONTROL, TEXT));
        states.addState(new int[] {}, surface(context, primary ? ACCENT : CONTROL, primary ? ACCENT : BORDER));
        button.setBackground(new RippleDrawable(ColorStateList.valueOf(0x335fffff), states, null));
        button.setElevation(0);
    }

    static CheckBox option(LinearLayout parent, String label) {
        CheckBox check = new CheckBox(parent.getContext());
        check.setText(label);
        check.setTextSize(15);
        check.setTextColor(new ColorStateList(new int[][] { {-android.R.attr.state_enabled}, {} },
            new int[] { MUTED, TEXT }));
        check.setButtonTintList(new ColorStateList(new int[][] {
            {-android.R.attr.state_enabled}, {android.R.attr.state_checked}, {} },
            new int[] { BORDER, ACCENT, MUTED }));
        check.setMinHeight(dp(parent.getContext(), 52));
        check.setPadding(0, dp(parent.getContext(), 6), 0, dp(parent.getContext(), 6));
        parent.addView(check, new LinearLayout.LayoutParams(-1, -2));
        return check;
    }

    static LinearLayout disclosure(LinearLayout parent, String title) {
        ToggleButton toggle = new ToggleButton(parent.getContext());
        toggle.setTextOff(title + "  +");
        toggle.setTextOn(title + "  −");
        toggle.setChecked(false);
        styleButton(toggle, false);
        toggle.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.topMargin = dp(parent.getContext(), 10);
        parent.addView(toggle, params);
        LinearLayout content = new LinearLayout(parent.getContext());
        content.setOrientation(LinearLayout.VERTICAL);
        content.setPadding(0, dp(parent.getContext(), 6), 0, dp(parent.getContext(), 4));
        content.setVisibility(View.GONE);
        parent.addView(content, new LinearLayout.LayoutParams(-1, -2));
        toggle.setOnCheckedChangeListener((button, expanded) -> content.setVisibility(expanded ? View.VISIBLE : View.GONE));
        return content;
    }

    static EditText field(LinearLayout parent, String label, String initial, boolean numeric) {
        text(parent, label, 13, MUTED);
        EditText input = new EditText(parent.getContext());
        input.setSingleLine();
        input.setInputType(numeric ? InputType.TYPE_CLASS_NUMBER | InputType.TYPE_NUMBER_FLAG_DECIMAL
            | InputType.TYPE_NUMBER_FLAG_SIGNED : InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
        input.setText(initial);
        styleField(input);
        LinearLayout.LayoutParams params = new LinearLayout.LayoutParams(-1, -2);
        params.bottomMargin = dp(parent.getContext(), 8);
        parent.addView(input, params);
        return input;
    }

    static void styleField(EditText input) {
        input.setTextColor(TEXT);
        input.setHintTextColor(MUTED);
        input.setTextSize(16);
        input.setMinHeight(dp(input.getContext(), 52));
        input.setPadding(dp(input.getContext(), 12), dp(input.getContext(), 12),
            dp(input.getContext(), 12), dp(input.getContext(), 12));
        StateListDrawable states = new StateListDrawable();
        states.addState(new int[] {android.R.attr.state_focused}, surface(input.getContext(), BACKGROUND, ACCENT));
        states.addState(new int[] {}, surface(input.getContext(), BACKGROUND, BORDER));
        input.setBackground(states);
        input.setSelectAllOnFocus(true);
    }

    private static GradientDrawable surface(Context context, int fill, int border) {
        GradientDrawable drawable = new GradientDrawable();
        drawable.setColor(fill);
        drawable.setCornerRadius(dp(context, 4));
        drawable.setStroke(dp(context, 1), border);
        return drawable;
    }
}
