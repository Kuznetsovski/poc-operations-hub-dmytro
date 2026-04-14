<?php
/**
 * WordPress Form Handler for WEDD PROJECT 2027
 * 
 * INSTRUKCJA INSTALACJI:
 * 1. Skopiuj ten plik do folderu motywu (np. wp-content/themes/twoje-motyw/functions.php)
 * 2. Lub dodaj ten kod do pliku functions.php swojego motywu
 * 3. Upewnij się, że formularz ma action="wp-json/wedding-form/v1/submit"
 */

// Rejestracja endpointu REST API dla formularza
add_action('rest_api_init', function() {
    register_rest_route('wedding-form/v1', '/submit', array(
        'methods' => 'POST',
        'callback' => 'wedding_form_submit_handler',
        'permission_callback' => '__return_true'
    ));
});

function wedding_form_submit_handler($request) {
    // Pobierz dane z formularza
    $data = $request->get_params();
    
    // Adres email odbiorcy
    $to = 'czajapawel@gmail.com';
    
    // Temat wiadomości
    $subject = 'Nowe zgłoszenie - Formularz WEDD PROJECT 2027';
    
    // Przygotuj treść emaila
    $message = "NOWE ZGŁOSZENIE Z FORMULARZA WEDD PROJECT 2027\n\n";
    $message .= "========================================\n\n";
    
    // Podstawowe dane
    $message .= "DANE PODSTAWOWE:\n";
    $message .= "Imiona młodej pary: " . sanitize_text_field($data['couple_names'] ?? '') . "\n";
    $message .= "Profil Instagram/Facebook: " . sanitize_text_field($data['social_profile'] ?? '') . "\n";
    $message .= "Email: " . sanitize_email($data['email'] ?? '') . "\n";
    $message .= "Telefon: " . sanitize_text_field($data['phone'] ?? '') . "\n";
    $message .= "Data ślubu: " . sanitize_text_field($data['wedding_date'] ?? '') . "\n";
    $message .= "Wesele 2-dniowe: " . sanitize_text_field($data['2day_wedding'] ?? '') . "\n";
    $message .= "Lokalizacja przyjęcia: " . sanitize_text_field($data['venue_location'] ?? '') . "\n";
    $message .= "Fotograf: " . sanitize_text_field($data['photographer'] ?? '') . "\n\n";
    
    // Szczegóły przyjęcia
    $message .= "SZCZEGÓŁY PRZYJĘCIA:\n";
    $message .= "Rodzaj stołów: " . sanitize_text_field($data['table_type'] ?? '') . "\n";
    $message .= "Liczba gości: " . sanitize_text_field($data['guest_count'] ?? '') . "\n";
    $message .= "Kolorystyka: " . sanitize_text_field($data['color_scheme'] ?? '') . "\n";
    
    if (!empty($data['decoration_style'])) {
        $styles = is_array($data['decoration_style']) ? $data['decoration_style'] : [$data['decoration_style']];
        $message .= "Styl dekoracji: " . implode(', ', array_map('sanitize_text_field', $styles)) . "\n";
    }
    
    $message .= "Preferowane kwiaty: " . sanitize_text_field($data['flower_preference'] ?? '') . "\n\n";
    
    // Ustawienia stołów
    $message .= "USTAWIENIA STOŁÓW:\n";
    if (!empty($data['table_items'])) {
        $items = is_array($data['table_items']) ? $data['table_items'] : [$data['table_items']];
        $message .= "Elementy na stołach: " . implode(', ', array_map('sanitize_text_field', $items)) . "\n";
    }
    $message .= "Zimna płyta: " . sanitize_text_field($data['cold_platter'] ?? '') . "\n";
    $message .= "Uwagi: " . sanitize_textarea_field($data['comments'] ?? '') . "\n\n";
    
    // Dekoracja stołu młodej pary
    if (!empty($data['couple_table'])) {
        $couple_items = is_array($data['couple_table']) ? $data['couple_table'] : [$data['couple_table']];
        $message .= "STÓŁ MŁODEJ PARY:\n";
        $message .= implode(', ', array_map('sanitize_text_field', $couple_items)) . "\n\n";
    }
    
    // Dekoracja stołów gości
    if (!empty($data['guest_tables'])) {
        $guest_items = is_array($data['guest_tables']) ? $data['guest_tables'] : [$data['guest_tables']];
        $message .= "STOŁY GOŚCI:\n";
        $message .= implode(', ', array_map('sanitize_text_field', $guest_items)) . "\n\n";
    }
    
    // Dodatkowe dekoracje
    if (!empty($data['additional'])) {
        $additional = is_array($data['additional']) ? $data['additional'] : [$data['additional']];
        $message .= "DODATKOWE:\n";
        $message .= implode(', ', array_map('sanitize_text_field', $additional)) . "\n\n";
    }
    
    // Dekoracja ceremonii
    $message .= "DEKORACJA CEREMONII:\n";
    $message .= "Czy dekoracja ceremonii: " . sanitize_text_field($data['ceremony_decoration'] ?? '') . "\n";
    
    if (!empty($data['ceremony_type'])) {
        $ceremony_types = is_array($data['ceremony_type']) ? $data['ceremony_type'] : [$data['ceremony_type']];
        $message .= "Rodzaj ceremonii: " . implode(', ', array_map('sanitize_text_field', $ceremony_types)) . "\n";
    }
    
    $message .= "Lokalizacja ceremonii: " . sanitize_text_field($data['ceremony_location'] ?? '') . "\n";
    
    if (!empty($data['ceremony_scope'])) {
        $ceremony_scope = is_array($data['ceremony_scope']) ? $data['ceremony_scope'] : [$data['ceremony_scope']];
        $message .= "Zakres dekoracji ceremonii: " . implode(', ', array_map('sanitize_text_field', $ceremony_scope)) . "\n";
    }
    $message .= "\n";
    
    // Bukiety
    $message .= "BUKIETY I BUTONIERKI:\n";
    $message .= "Czy bukiety: " . sanitize_text_field($data['bouquet'] ?? '') . "\n";
    
    if (!empty($data['bouquet_style'])) {
        $bouquet_styles = is_array($data['bouquet_style']) ? $data['bouquet_style'] : [$data['bouquet_style']];
        $message .= "Styl bukietu: " . implode(', ', array_map('sanitize_text_field', $bouquet_styles)) . "\n";
    }
    
    if (!empty($data['bouquet_count'])) {
        $bouquet_counts = is_array($data['bouquet_count']) ? $data['bouquet_count'] : [$data['bouquet_count']];
        $message .= "Ilość bukietów: " . implode(', ', array_map('sanitize_text_field', $bouquet_counts)) . "\n";
    }
    
    if (!empty($data['boutonnieres'])) {
        $boutonnieres = is_array($data['boutonnieres']) ? $data['boutonnieres'] : [$data['boutonnieres']];
        $message .= "Butonierki: " . implode(', ', array_map('sanitize_text_field', $boutonnieres)) . "\n";
    }
    
    if (!empty($data['other_floral'])) {
        $other_floral = is_array($data['other_floral']) ? $data['other_floral'] : [$data['other_floral']];
        $message .= "Inne dodatki florystyczne: " . implode(', ', array_map('sanitize_text_field', $other_floral)) . "\n";
    }
    $message .= "\n";
    
    // Budżet
    $message .= "BUDŻET:\n";
    $message .= "Przyjęcie: " . sanitize_text_field($data['budget_reception'] ?? '') . "\n";
    $message .= "Ceremonia: " . sanitize_text_field($data['budget_ceremony'] ?? '') . "\n\n";
    
    // Informacje o załącznikach
    $message .= "ZAŁĄCZNIKI:\n";
    if (!empty($_FILES['reception_photos'])) {
        $message .= "Zdjęcia inspiracji przyjęcia: " . count($_FILES['reception_photos']['name']) . " plik(ów)\n";
    }
    if (!empty($_FILES['ceremony_photos'])) {
        $message .= "Zdjęcia inspiracji ceremonii: " . count($_FILES['ceremony_photos']['name']) . " plik(ów)\n";
    }
    if (!empty($_FILES['bouquet_photos'])) {
        $message .= "Zdjęcia inspiracji bukietu: " . count($_FILES['bouquet_photos']['name']) . " plik(ów)\n";
    }
    
    // Nagłówki emaila
    $headers = array(
        'Content-Type: text/plain; charset=UTF-8',
        'From: ' . get_bloginfo('name') . ' <' . get_option('admin_email') . '>',
        'Reply-To: ' . sanitize_email($data['email'] ?? get_option('admin_email'))
    );
    
    // Przetwarzanie załączników
    $attachments = array();
    
    // Funkcja pomocnicza do zapisywania plików tymczasowych
    if (!empty($_FILES)) {
        foreach ($_FILES as $key => $file) {
            if (is_array($file['name'])) {
                // Multiple files
                foreach ($file['name'] as $index => $filename) {
                    if (!empty($filename) && $file['error'][$index] === UPLOAD_ERR_OK) {
                        $tmp_name = $file['tmp_name'][$index];
                        $attachments[] = $tmp_name;
                    }
                }
            } else {
                // Single file
                if (!empty($file['name']) && $file['error'] === UPLOAD_ERR_OK) {
                    $attachments[] = $file['tmp_name'];
                }
            }
        }
    }
    
    // Wyślij email
    $sent = wp_mail($to, $subject, $message, $headers, $attachments);
    
    // Zwróć odpowiedź JSON
    if ($sent) {
        return new WP_REST_Response(array(
            'success' => true,
            'message' => 'Formularz został wysłany pomyślnie!'
        ), 200);
    } else {
        return new WP_REST_Response(array(
            'success' => false,
            'message' => 'Wystąpił błąd podczas wysyłania formularza.'
        ), 500);
    }
}


