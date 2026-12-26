import 'dart:convert';

import 'package:image_picker/image_picker.dart';

/// Captures or picks a real photo from the Android camera or gallery and returns
/// a compact JPEG base64 data URI ready for Rust `sutra-ffi` Photo-to-ASCII rendering.
class PhotoPickerService {
  final ImagePicker _picker = ImagePicker();

  Future<({String dataUri, String base64Raw, String filename})?> pickPhoto({
    required bool fromCamera,
  }) async {
    try {
      final file = await _picker.pickImage(
        source: fromCamera ? ImageSource.camera : ImageSource.gallery,
        maxWidth: 960,
        imageQuality: 80,
      );
      if (file == null) return null;
      final bytes = await file.readAsBytes();
      final b64 = base64Encode(bytes);
      return (
        dataUri: 'data:image/jpeg;base64,$b64',
        base64Raw: b64,
        filename: file.name,
      );
    } catch (_) {
      return null;
    }
  }
}
