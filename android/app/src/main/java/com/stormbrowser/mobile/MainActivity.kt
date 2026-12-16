package com.stormbrowser.mobile

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Bitmap
import android.os.Bundle
import android.text.Editable
import android.text.TextWatcher
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import com.google.android.material.bottomsheet.BottomSheetDialog
import com.stormbrowser.mobile.databinding.ActivityMainBinding
import com.stormbrowser.mobile.databinding.DialogTabsBinding

class MainActivity : AppCompatActivity() {

    private lateinit var binding: ActivityMainBinding
    private val tabs = mutableListOf<BrowserTab>()
    private var activeTabId: Int = -1
    private var nextTabId: Int = 1
    private var tabsDialog: BottomSheetDialog? = null
    private var tabsAdapter: TabsAdapter? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        setupListeners()
        setupSystemBackNavigation()
        createNewTab(activate = true)
    }

    private fun setupListeners() {
        binding.addressInput.setOnEditorActionListener { _, actionId, event ->
            val isSubmit = actionId == EditorInfo.IME_ACTION_GO ||
                actionId == EditorInfo.IME_ACTION_SEARCH ||
                (event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            if (isSubmit) {
                navigateActiveTab(binding.addressInput.text.toString())
                hideKeyboard(binding.addressInput)
                binding.addressInput.clearFocus()
                true
            } else {
                false
            }
        }

        binding.addressInput.addTextChangedListener(object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {
                binding.clearAddressBtn.visibility =
                    if (!s.isNullOrEmpty() && binding.addressInput.hasFocus()) View.VISIBLE else View.GONE
            }
            override fun afterTextChanged(s: Editable?) {}
        })

        binding.addressInput.setOnFocusChangeListener { _, hasFocus ->
            binding.clearAddressBtn.visibility =
                if (hasFocus && !binding.addressInput.text.isNullOrEmpty()) View.VISIBLE else View.GONE
        }

        binding.clearAddressBtn.setOnClickListener {
            binding.addressInput.setText("")
        }

        binding.homeSearchInput.setOnEditorActionListener { _, actionId, event ->
            val isSubmit = actionId == EditorInfo.IME_ACTION_SEARCH ||
                actionId == EditorInfo.IME_ACTION_GO ||
                (event?.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN)
            if (isSubmit) {
                submitHomeSearch()
                true
            } else {
                false
            }
        }

        binding.homeSearchBtn.setOnClickListener { submitHomeSearch() }

        binding.shortcutGoogle.setOnClickListener { navigateActiveTab("https://www.google.com") }
        binding.shortcutYoutube.setOnClickListener { navigateActiveTab("https://www.youtube.com") }
        binding.shortcutGithub.setOnClickListener { navigateActiveTab("https://github.com") }
        binding.shortcutWikipedia.setOnClickListener { navigateActiveTab("https://www.wikipedia.org") }
        binding.shortcutChatGpt.setOnClickListener { navigateActiveTab("https://chatgpt.com") }
        binding.shortcutGmail.setOnClickListener { navigateActiveTab("https://mail.google.com") }

        binding.backBtn.setOnClickListener { goBackInActiveTab() }
        binding.forwardBtn.setOnClickListener { goForwardInActiveTab() }
        binding.reloadBtn.setOnClickListener { toggleReloadOrStop() }
        binding.homeBtn.setOnClickListener { goHomeInActiveTab() }
        binding.brandButton.setOnClickListener { goHomeInActiveTab() }

        binding.newTabBtn.setOnClickListener { createNewTab(activate = true) }
        binding.bottomNewTabBtn.setOnClickListener { createNewTab(activate = true) }
        binding.tabCountBtn.setOnClickListener { showTabsSheet() }

        binding.errorRetryBtn.setOnClickListener {
            val tab = getActiveTab() ?: return@setOnClickListener
            tab.errorDescription = null
            tab.errorUrl = null
            if (tab.url.isNotBlank()) {
                tab.webView?.loadUrl(tab.url)
            }
            renderActiveTabUi()
        }
        binding.errorHomeBtn.setOnClickListener { goHomeInActiveTab() }
    }

    private fun setupSystemBackNavigation() {
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val tab = getActiveTab()
                if (tab != null && !tab.isHome) {
                    goBackInActiveTab()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                    isEnabled = true
                }
            }
        })
    }

    private fun submitHomeSearch() {
        val query = binding.homeSearchInput.text.toString().trim()
        if (query.isEmpty()) return
        hideKeyboard(binding.homeSearchInput)
        binding.homeSearchInput.setText("")
        navigateActiveTab(query)
    }

    private fun getActiveTab(): BrowserTab? = tabs.find { it.id == activeTabId }

    private fun createNewTab(activate: Boolean = true, initialUrl: String? = null) {
        val id = nextTabId++
        val tab = BrowserTab(
            id = id,
            title = if (tabs.isEmpty()) "STORM Home" else "New Tab",
            isHome = initialUrl.isNullOrBlank()
        )
        tab.webView = createConfiguredWebView(tab)
        binding.webViewContainer.addView(
            tab.webView,
            FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        )
        tabs.add(tab)
        if (activate || activeTabId == -1) {
            activeTabId = tab.id
        }
        if (!initialUrl.isNullOrBlank() && UrlResolver.isAllowedWebUrl(initialUrl)) {
            tab.isHome = false
            tab.url = initialUrl
            tab.webView?.loadUrl(initialUrl)
        }
        renderActiveTabUi()
    }

    private fun switchToTab(tabId: Int) {
        if (tabs.any { it.id == tabId }) {
            activeTabId = tabId
            renderActiveTabUi()
        }
    }

    private fun closeTab(tabId: Int) {
        val index = tabs.indexOfFirst { it.id == tabId }
        if (index == -1) return
        val closing = tabs.removeAt(index)
        disposeWebView(closing)

        if (tabs.isEmpty()) {
            activeTabId = -1
            createNewTab(activate = true)
            return
        }

        if (closing.id == activeTabId) {
            val nextIdx = index.coerceAtMost(tabs.lastIndex)
            activeTabId = tabs[nextIdx].id
        }
        renderActiveTabUi()
    }

    private fun navigateActiveTab(rawInput: String) {
        val tab = getActiveTab() ?: return
        when (val resolved = UrlResolver.resolve(rawInput)) {
            is ResolvedInput.Blocked -> {
                Toast.makeText(this, resolved.reason, Toast.LENGTH_SHORT).show()
            }
            is ResolvedInput.WebUrl -> {
                tab.isHome = false
                tab.errorUrl = null
                tab.errorDescription = null
                tab.url = resolved.url
                tab.isLoading = true
                tab.webView?.loadUrl(resolved.url)
                renderActiveTabUi()
            }
        }
    }

    private fun goBackInActiveTab() {
        val tab = getActiveTab() ?: return
        if (tab.isHome) return
        val wv = tab.webView
        if (wv != null && wv.canGoBack()) {
            tab.errorUrl = null
            tab.errorDescription = null
            wv.goBack()
        } else {
            goHomeInActiveTab()
        }
    }

    private fun goForwardInActiveTab() {
        val tab = getActiveTab() ?: return
        val wv = tab.webView ?: return
        if (!tab.isHome && wv.canGoForward()) {
            tab.errorUrl = null
            tab.errorDescription = null
            wv.goForward()
        }
    }

    private fun toggleReloadOrStop() {
        val tab = getActiveTab() ?: return
        if (tab.isHome) return
        val wv = tab.webView ?: return
        if (tab.isLoading) {
            wv.stopLoading()
            tab.isLoading = false
        } else {
            tab.errorUrl = null
            tab.errorDescription = null
            wv.reload()
        }
        renderActiveTabUi()
    }

    private fun goHomeInActiveTab() {
        val tab = getActiveTab() ?: return
        tab.webView?.stopLoading()
        tab.webView?.clearHistory()
        tab.isHome = true
        tab.isLoading = false
        tab.progress = 0
        tab.url = ""
        tab.title = "STORM Home"
        tab.errorUrl = null
        tab.errorDescription = null
        renderActiveTabUi()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun createConfiguredWebView(tab: BrowserTab): WebView {
        return WebView(this).apply {
            visibility = View.GONE
            setBackgroundColor(getColor(R.color.storm_bg_main))

            settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                useWideViewPort = true
                loadWithOverviewMode = true
                builtInZoomControls = true
                displayZoomControls = false
                allowFileAccess = false
                allowContentAccess = false
                @Suppress("DEPRECATION")
                allowFileAccessFromFileURLs = false
                @Suppress("DEPRECATION")
                allowUniversalAccessFromFileURLs = false
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            }

            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val target = request?.url?.toString() ?: return true
                    return !UrlResolver.isAllowedWebUrl(target)
                }

                override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                    if (tab.isHome) return
                    tab.isLoading = true
                    tab.errorUrl = null
                    tab.errorDescription = null
                    if (UrlResolver.isAllowedWebUrl(url)) {
                        tab.url = url ?: tab.url
                    }
                    if (tab.id == activeTabId) renderActiveTabUi()
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    if (tab.isHome) return
                    tab.isLoading = false
                    if (UrlResolver.isAllowedWebUrl(url)) {
                        tab.url = url ?: tab.url
                    }
                    val pageTitle = view?.title
                    if (!pageTitle.isNullOrBlank() && !pageTitle.startsWith("data:")) {
                        tab.title = pageTitle
                    }
                    if (tab.id == activeTabId) renderActiveTabUi()
                }

                override fun onReceivedError(
                    view: WebView?,
                    request: WebResourceRequest?,
                    error: WebResourceError?
                ) {
                    if (request?.isForMainFrame != true) return
                    tab.isLoading = false
                    tab.errorUrl = request.url?.toString() ?: tab.url
                    tab.errorDescription = error?.description?.toString() ?: "Unable to load webpage."
                    if (tab.id == activeTabId) renderActiveTabUi()
                }
            }

            webChromeClient = object : WebChromeClient() {
                override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    if (tab.isHome) return
                    tab.progress = newProgress
                    if (tab.id == activeTabId) {
                        binding.loadingProgress.progress = newProgress
                        binding.loadingProgress.visibility =
                            if (newProgress in 1..99 && tab.isLoading) View.VISIBLE else View.GONE
                    }
                }

                override fun onReceivedTitle(view: WebView?, title: String?) {
                    if (tab.isHome || title.isNullOrBlank()) return
                    tab.title = title
                    tabsAdapter?.submitList(tabs, activeTabId)
                }
            }
        }
    }

    private fun renderActiveTabUi() {
        val active = getActiveTab()

        for (t in tabs) {
            val shouldShowWeb = active != null &&
                t.id == active.id &&
                !t.isHome &&
                t.errorDescription == null
            t.webView?.visibility = if (shouldShowWeb) View.VISIBLE else View.GONE
        }

        binding.tabCountBtn.text = tabs.size.toString()
        tabsAdapter?.submitList(tabs, activeTabId)

        if (active == null) return

        binding.homeScrollView.visibility = if (active.isHome) View.VISIBLE else View.GONE
        binding.errorLayout.visibility =
            if (!active.isHome && active.errorDescription != null) View.VISIBLE else View.GONE

        if (active.errorDescription != null) {
            binding.errorUrlText.text = active.errorUrl ?: active.url
            binding.errorDescriptionText.text = active.errorDescription
        }

        if (!binding.addressInput.hasFocus()) {
            binding.addressInput.setText(if (active.isHome) "" else active.url)
        }

        binding.addressIcon.setImageResource(
            if (!active.isHome && active.url.startsWith("https://")) {
                R.drawable.ic_lock
            } else {
                R.drawable.ic_search
            }
        )

        binding.loadingProgress.visibility =
            if (!active.isHome && active.isLoading && active.progress in 1..99) {
                View.VISIBLE
            } else {
                View.GONE
            }
        binding.loadingProgress.progress = active.progress

        binding.reloadBtn.setImageResource(
            if (!active.isHome && active.isLoading) R.drawable.ic_close else R.drawable.ic_reload
        )
        binding.reloadBtn.isEnabled = !active.isHome
        binding.reloadBtn.alpha = if (active.isHome) 0.35f else 1.0f

        val canBack = !active.isHome
        val canForward = !active.isHome && (active.webView?.canGoForward() == true)
        binding.backBtn.isEnabled = canBack
        binding.backBtn.alpha = if (canBack) 1.0f else 0.35f
        binding.forwardBtn.isEnabled = canForward
        binding.forwardBtn.alpha = if (canForward) 1.0f else 0.35f
    }

    private fun showTabsSheet() {
        val dialog = tabsDialog ?: BottomSheetDialog(this).also { d ->
            val sheetBinding = DialogTabsBinding.inflate(layoutInflater)
            tabsAdapter = TabsAdapter(
                onSelectTab = { tab ->
                    switchToTab(tab.id)
                    d.dismiss()
                },
                onCloseTab = { tab ->
                    closeTab(tab.id)
                }
            )
            sheetBinding.tabsRecyclerView.layoutManager = LinearLayoutManager(this)
            sheetBinding.tabsRecyclerView.adapter = tabsAdapter
            sheetBinding.dialogNewTabBtn.setOnClickListener {
                createNewTab(activate = true)
                d.dismiss()
            }
            d.setContentView(sheetBinding.root)
            tabsDialog = d
        }
        tabsAdapter?.submitList(tabs, activeTabId)
        dialog.show()
    }

    private fun disposeWebView(tab: BrowserTab) {
        tab.webView?.let { wv ->
            wv.stopLoading()
            binding.webViewContainer.removeView(wv)
            wv.destroy()
        }
        tab.webView = null
    }

    private fun hideKeyboard(view: View) {
        val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
        imm.hideSoftInputFromWindow(view.windowToken, 0)
    }

    override fun onDestroy() {
        tabsDialog?.dismiss()
        tabs.forEach { disposeWebView(it) }
        tabs.clear()
        super.onDestroy()
    }
}
