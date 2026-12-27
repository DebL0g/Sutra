//! Panic-safe C-ABI boundary for `dart:ffi` (`libsutra_ffi.so` on Android, `sutra_ffi.dll` on Windows).
#![allow(unsafe_code)]

use crate::engine::SutraEngine;
use std::ffi::{CStr, CString};
use std::os::raw::c_char;
use std::panic::{catch_unwind, AssertUnwindSafe};

/// Opaque handle owned by Flutter/Dart and released with [`sutra_close`].
pub struct SutraHandle {
    engine: SutraEngine,
}

fn to_c_string(text: String) -> *mut c_char {
    match CString::new(text) {
        Ok(cs) => cs.into_raw(),
        Err(_) => CString::new(r#"{"ok":false,"error":"response contained interior NUL byte"}"#)
            .expect("static JSON has no NUL")
            .into_raw(),
    }
}

/// Opens a SUTRA engine backed by `db_path` (UTF-8 C string, or `":memory:"`).
/// Returns null if opening fails.
///
/// # Safety
/// `db_path` must be a valid NUL-terminated UTF-8 C string pointer.
#[no_mangle]
pub unsafe extern "C" fn sutra_open(db_path: *const c_char) -> *mut SutraHandle {
    if db_path.is_null() {
        return std::ptr::null_mut();
    }
    let result = catch_unwind(|| {
        let Ok(path_str) = CStr::from_ptr(db_path).to_str() else {
            return std::ptr::null_mut();
        };
        match SutraEngine::open(path_str) {
            Ok(engine) => Box::into_raw(Box::new(SutraHandle { engine })),
            Err(_) => std::ptr::null_mut(),
        }
    });
    result.unwrap_or(std::ptr::null_mut())
}

/// Invokes a JSON RPC method on `handle`. Caller MUST free the returned pointer with [`sutra_free_string`].
///
/// # Safety
/// `handle` must be a live pointer returned by [`sutra_open`].
/// `method` and `payload_json` must be valid NUL-terminated UTF-8 C string pointers (or null for empty payload).
#[no_mangle]
pub unsafe extern "C" fn sutra_call(
    handle: *mut SutraHandle,
    method: *const c_char,
    payload_json: *const c_char,
) -> *mut c_char {
    if handle.is_null() || method.is_null() {
        return to_c_string(r#"{"ok":false,"error":"null FFI handle or method"}"#.to_string());
    }

    let response = catch_unwind(AssertUnwindSafe(|| {
        let engine = &(*handle).engine;
        let Ok(method_str) = CStr::from_ptr(method).to_str() else {
            return r#"{"ok":false,"error":"invalid UTF-8 method name"}"#.to_string();
        };
        let payload_str = if payload_json.is_null() {
            "{}"
        } else {
            match CStr::from_ptr(payload_json).to_str() {
                Ok(s) => s,
                Err(_) => return r#"{"ok":false,"error":"invalid UTF-8 payload"}"#.to_string(),
            }
        };
        engine.call_json(method_str, payload_str)
    }));

    match response {
        Ok(json) => to_c_string(json),
        Err(_) => {
            to_c_string(r#"{"ok":false,"error":"internal Rust panic across FFI"}"#.to_string())
        }
    }
}

/// Frees a string returned by [`sutra_call`].
///
/// # Safety
/// `ptr` must be null or a pointer previously returned by [`sutra_call`] and not yet freed.
#[no_mangle]
pub unsafe extern "C" fn sutra_free_string(ptr: *mut c_char) {
    if !ptr.is_null() {
        let _ = catch_unwind(AssertUnwindSafe(|| {
            drop(CString::from_raw(ptr));
        }));
    }
}

/// Closes and deallocates a [`SutraHandle`], zeroizing any unlocked vault session key.
///
/// # Safety
/// `handle` must be null or a live pointer returned by [`sutra_open`] and not yet closed.
#[no_mangle]
pub unsafe extern "C" fn sutra_close(handle: *mut SutraHandle) {
    if !handle.is_null() {
        let _ = catch_unwind(AssertUnwindSafe(|| {
            drop(Box::from_raw(handle));
        }));
    }
}
