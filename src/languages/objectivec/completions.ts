import type { CompletionItem, SuggestionKind, VocabularyPack } from '../types'

/** Shorthand: items('NSString NSArray', 'class'). */
const items = (labels: string, kind: SuggestionKind): CompletionItem[] =>
  labels.split(/\s+/).filter(Boolean).map((label) => ({ label, kind }))

/** A framework, on when the snippet imports it: `#import <Name/Name.h>` or `@import Name;`. */
function framework(name: string, globals: CompletionItem[]): VocabularyPack {
  return { name, detect: new RegExp(`^\\s*(#\\s*import\\s*<${name}/${name}\\.h>|@import\\s+${name}\\s*;)`, 'm'), globals }
}

const foundation = [
  ...items('NSObject NSString NSMutableString NSArray NSMutableArray NSDictionary NSMutableDictionary NSSet NSMutableSet NSNumber NSValue NSNull', 'class'),
  ...items('NSData NSDate NSURL NSURLRequest NSURLSession NSURLSessionDataTask NSURLResponse NSHTTPURLResponse NSError NSException NSIndexSet NSIndexPath NSCharacterSet', 'class'),
  ...items('NSJSONSerialization NSUserDefaults NSNotificationCenter NSNotification NSBundle NSFileManager NSCoder NSKeyedArchiver NSKeyedUnarchiver NSCache NSUUID NSPredicate NSSortDescriptor NSDateFormatter NSLock', 'class'),
  ...items('NSCoding NSSecureCoding NSCopying NSFastEnumeration', 'interface'),
  ...items('NSNotificationName NSErrorDomain NSComparisonResult NSRange NSTimeInterval NSStringEncoding', 'type'),
  ...items('NSLog NSStringFromClass NSStringFromSelector NSMakeRange NSLocalizedString dispatch_async dispatch_sync dispatch_once dispatch_after dispatch_barrier_async dispatch_get_main_queue dispatch_get_global_queue dispatch_queue_create dispatch_time', 'function'),
  ...items('alloc init new copy mutableCopy description isEqual hash count length firstObject lastObject objectAtIndex objectForKey setObject addObject removeObject containsObject', 'method'),
  ...items('stringWithFormat stringByAppendingString stringByTrimmingCharactersInSet componentsSeparatedByString hasPrefix hasSuffix isEqualToString lowercaseString uppercaseString integerValue boolValue', 'method'),
  ...items('enumerateObjectsUsingBlock indexesOfObjectsPassingTest objectsAtIndexes sortedArrayUsingComparator filteredArrayUsingPredicate valueForKey arrayWithArray dictionaryWithDictionary', 'method'),
  ...items('dataTaskWithURL dataTaskWithRequest resume sharedSession JSONObjectWithData dataWithJSONObject standardUserDefaults defaultCenter postNotificationName addObserver removeObserver', 'method'),
  ...items('encodeObject decodeObjectOfClass forKey supportsSecureCoding initWithCoder encodeWithCoder', 'method'),
  ...items('NSOrderedAscending NSOrderedSame NSOrderedDescending NSNotFound NSUTF8StringEncoding DISPATCH_QUEUE_CONCURRENT DISPATCH_QUEUE_SERIAL DISPATCH_TIME_NOW NSEC_PER_SEC', 'variable'),
]

const uikit = [
  ...items('UIApplication UIViewController UITableViewController UINavigationController UIView UILabel UIButton UIImageView UITextField UILayoutGuide UIScrollView UIStackView UIWindow UIScreen UIColor UIFont UIImage', 'class'),
  ...items('UITableView UITableViewCell UICollectionView UICollectionViewCell UIAlertController UIAlertAction NSLayoutConstraint UIGestureRecognizer UITapGestureRecognizer', 'class'),
  ...items('UITableViewDataSource UITableViewDelegate UICollectionViewDataSource UITextFieldDelegate UIApplicationDelegate', 'interface'),
  ...items('viewDidLoad viewWillAppear viewDidAppear viewWillDisappear layoutSubviews initWithFrame addSubview removeFromSuperview setNeedsLayout reloadData', 'method'),
  ...items('registerClass forCellReuseIdentifier dequeueReusableCellWithIdentifier forIndexPath numberOfRowsInSection cellForRowAtIndexPath didSelectRowAtIndexPath deselectRowAtIndexPath', 'method'),
  ...items('presentViewController dismissViewControllerAnimated pushViewController animated completion animateWithDuration activateConstraints', 'method'),
  ...items('translatesAutoresizingMaskIntoConstraints topAnchor bottomAnchor leadingAnchor trailingAnchor widthAnchor heightAnchor centerXAnchor centerYAnchor safeAreaLayoutGuide layoutMarginsGuide layoutMargins constraintEqualToAnchor constant', 'property'),
  ...items('textLabel text textColor font backgroundColor layer frame bounds hidden alpha tableView navigationItem title view', 'property'),
  ...items('systemBackgroundColor systemBlueColor whiteColor labelColor secondaryLabelColor systemFontOfSize boldSystemFontOfSize preferredFontForTextStyle', 'method'),
  ...items('UIEdgeInsetsMake UIFontTextStyleHeadline UIFontTextStyleBody UIControlStateNormal UIControlEventTouchUpInside', 'variable'),
]

/** UIKit imports Foundation, so its pack carries Foundation's names too. */
export const packs: VocabularyPack[] = [framework('Foundation', foundation), framework('UIKit', [...uikit, ...foundation])]
