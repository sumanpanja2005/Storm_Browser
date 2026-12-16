package com.stormbrowser.mobile

import android.view.LayoutInflater
import android.view.ViewGroup
import android.webkit.WebView
import androidx.recyclerview.widget.RecyclerView
import com.stormbrowser.mobile.databinding.ItemTabBinding

data class BrowserTab(
    val id: Int,
    var title: String = "STORM Home",
    var url: String = "",
    var isHome: Boolean = true,
    var isLoading: Boolean = false,
    var progress: Int = 0,
    var errorUrl: String? = null,
    var errorDescription: String? = null,
    var webView: WebView? = null
)

class TabsAdapter(
    private val onSelectTab: (BrowserTab) -> Unit,
    private val onCloseTab: (BrowserTab) -> Unit
) : RecyclerView.Adapter<TabsAdapter.TabViewHolder>() {

    private var tabs: List<BrowserTab> = emptyList()
    private var activeTabId: Int = -1

    fun submitList(newTabs: List<BrowserTab>, currentActiveId: Int) {
        tabs = newTabs.toList()
        activeTabId = currentActiveId
        notifyDataSetChanged()
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): TabViewHolder {
        val binding = ItemTabBinding.inflate(LayoutInflater.from(parent.context), parent, false)
        return TabViewHolder(binding)
    }

    override fun onBindViewHolder(holder: TabViewHolder, position: Int) {
        val tab = tabs[position]
        holder.bind(tab, tab.id == activeTabId)
    }

    override fun getItemCount(): Int = tabs.size

    inner class TabViewHolder(private val binding: ItemTabBinding) :
        RecyclerView.ViewHolder(binding.root) {

        fun bind(tab: BrowserTab, isActive: Boolean) {
            binding.tabTitleText.text = tab.title
            binding.tabUrlText.text = if (tab.isHome) "STORM Home" else tab.url
            binding.tabRowRoot.setBackgroundResource(
                if (isActive) R.drawable.bg_tab_active else R.drawable.bg_card_surface
            )
            binding.root.setOnClickListener { onSelectTab(tab) }
            binding.closeTabItemBtn.setOnClickListener { onCloseTab(tab) }
        }
    }
}
