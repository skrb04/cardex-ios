import UIKit
import Capacitor

/// The default CAPBridgeViewController lets its WKWebView's scroll view rubber-band
/// past the top/bottom of a page's content (native iOS overscroll bounce). Pull-to-
/// refresh is already handled with a custom touch-driven gesture in the web layer, so
/// this bounce is never needed and just makes every scrollable screen feel like it
/// scrolls past its real length. Disable it here instead of fighting it with CSS,
/// since `overscroll-behavior` on the page doesn't reliably suppress WKWebView's own
/// UIScrollView bounce.
class NonBouncingViewController: CAPBridgeViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        webView?.scrollView.bounces = false
        webView?.scrollView.alwaysBounceVertical = false
        webView?.scrollView.alwaysBounceHorizontal = false

        // A third-party app's WKWebView isn't visible to Safari's Web
        // Inspector at all unless it opts in -- unlike Safari's own tabs,
        // which always are. Without this, "Develop > (device) > ApexGarage"
        // just never appears, no matter how correctly Web Inspector is
        // enabled on the phone or the Mac.
        if #available(iOS 16.4, *) {
            webView?.isInspectable = true
        }
    }
}
