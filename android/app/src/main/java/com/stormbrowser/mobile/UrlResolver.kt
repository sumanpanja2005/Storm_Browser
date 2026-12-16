package com.stormbrowser.mobile

import android.net.Uri
import java.net.URLEncoder

sealed class ResolvedInput {
    data class WebUrl(val url: String) : ResolvedInput()
    data class Blocked(val reason: String) : ResolvedInput()
}

object UrlResolver {
    private val allowedSchemes = setOf("http", "https")
    private val schemeRegex = Regex("^([a-zA-Z][a-zA-Z0-9+.-]*):(.*)$")
    private val domainRegex = Regex("^[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}(:\\d+)?(/.*)?$")

    fun isAllowedWebUrl(rawUrl: String?): Boolean {
        if (rawUrl.isNullOrBlank()) return false
        val uri = Uri.parse(rawUrl.trim())
        val scheme = uri.scheme?.lowercase() ?: return false
        return scheme in allowedSchemes && !uri.host.isNullOrBlank()
    }

    fun resolve(rawInput: String): ResolvedInput {
        val trimmed = rawInput.trim()
        if (trimmed.isEmpty()) {
            return ResolvedInput.Blocked("Enter a website address or search query.")
        }

        val schemeMatch = schemeRegex.matchEntire(trimmed)
        if (schemeMatch != null) {
            val scheme = schemeMatch.groupValues[1].lowercase()
            val remainder = schemeMatch.groupValues[2]
            val isPortOnly = remainder.matches(Regex("^\\d+(/.*|\\?.*|#.*)?$")) && !remainder.startsWith("//")
            if (!isPortOnly) {
                if (scheme !in allowedSchemes) {
                    return ResolvedInput.Blocked("Blocked unsafe URL scheme \"$scheme:\"")
                }
                return if (isAllowedWebUrl(trimmed)) {
                    ResolvedInput.WebUrl(trimmed)
                } else {
                    ResolvedInput.Blocked("Malformed URL.")
                }
            }
        }

        if (!trimmed.contains(' ') && domainRegex.matches(trimmed)) {
            val candidate = "https://$trimmed"
            if (isAllowedWebUrl(candidate)) {
                return ResolvedInput.WebUrl(candidate)
            }
        }

        val encoded = URLEncoder.encode(trimmed, "UTF-8")
        return ResolvedInput.WebUrl("https://www.google.com/search?q=$encoded")
    }
}
