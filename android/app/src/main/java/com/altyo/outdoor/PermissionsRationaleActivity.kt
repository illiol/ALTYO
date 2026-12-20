package com.altyo.outdoor

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView

/** Écran exigé par Health Connect : explique pourquoi ALTYO lit ces données (lien « Règles de confidentialité »). */
class PermissionsRationaleActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val text = TextView(this).apply {
            setPadding(48, 48, 48, 48)
            textSize = 16f
            text = """
                ALTYO et Health Connect

                ALTYO lit dans Health Connect, en lecture seule :
                • vos séances d'entraînement (sport, début, fin) ;
                • la distance et la fréquence cardiaque de ces séances ;
                • la trace GPS d'une séance, uniquement si vous l'autorisez pour cette séance.
                • si vous l'autorisez : votre fréquence cardiaque au repos et votre variabilité cardiaque (HRV) des 31 derniers jours, pour estimer votre état de forme.

                Ces données servent uniquement à remplir votre journal d'entraînement, vos statistiques, votre état de forme et votre plan dans ALTYO. La fréquence cardiaque au repos et l'HRV ne sont pas enregistrées en ligne ; elles ne sont transmises au coach Gemini que si vous lui demandez d'expliquer une proposition qui les cite. Elles restent sur votre téléphone, et ne sont envoyées dans votre espace en ligne que si vous utilisez un compte en ligne. Elles ne sont ni vendues ni utilisées pour de la publicité.

                Vous pouvez retirer l'accès à tout moment dans Health Connect › Autorisations des applications › ALTYO.
            """.trimIndent()
        }
        setContentView(ScrollView(this).apply { addView(text) })
    }
}
